import { createState } from './state.js';
import { createCombat } from './combat.js';
import { definition } from './definition.js';

// Battle Simulator (Keep of the Lich-Lord, book 239)
// Fighting Fantasy: opposed 2d6 + SKILL; ties miss, normal wounds cost 2 STAMINA.
// Luck modifies a landed hit; narrative bonuses and unmodeled effects are entered manually.
// Encounter-specific damage and temporary penalties are manual overrides.

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

export function createLichLordPanel(definition) {
  const { id, stateKey: key, i18nPrefix, language } = definition;
  const sharedLabels = language === 'bg' ? {
    'battlesim.title': 'ui.title',
    'battlesim.default_enemy': 'ui.enemy',
    'battlesim.no_active_playthrough': 'ui.no_active_playthrough',
    'btn.close': 'ui.close',
  } : {};
  const t = (name, args) => {
    const local = sharedLabels[name];
    const translated = local ? i18nPrefix + '.' + local : name.replace(/^battlesim239\./, i18nPrefix + '.');
    return translate(translated, args);
  };
  const simulatorContext = () => ({
    currentPlaythrough, saveState, escapeHtml, t, SVG_SKULL, SVG_TROPHY,
    _appendLog, _bothAlive, _checkBattleEnd, _data, _enemyName, _enemyNameSafe,
    _notReady, _recordOutcome, _renderAll, _roll2d6, _runThreeWayRound,
    _secondName, _secondNameSafe,
  });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext, key);
  const {
    _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _secondName, _secondNameSafe,
    _resetEncounterKnobs, _bothAlive, _runRound, _runThreeWayRound, _checkBattleEnd,
    _testLuck, _skipLuck, _resetBattle,
  } = createCombat(simulatorContext);

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(`${key}-status`);
    if (!d || !el) return;
    const notReady = _notReady(d);
    const hasEnemy = d.enemy.staminaMax > 0;
    const enemyDead = hasEnemy && d.enemy.stamina <= 0 && (!d.secondEnemy.active || d.secondEnemy.stamina <= 0);
    if (notReady)              el.innerHTML = t('battlesim239.status.not_ready');
    else if (d.player.stamina <= 0) el.innerHTML = t('battlesim239.status.fallen', { skull: SVG_SKULL });
    else if (enemyDead)        el.innerHTML = t('battlesim239.status.victory', { trophy: SVG_TROPHY });
    else                       el.innerHTML = '';
    const over = notReady || d.player.stamina <= 0 || enemyDead;
    document.getElementById(`${key}-round`).disabled = over || !!d.pendingLuckQueue.length;
    document.getElementById(`${key}-luck-yes`).disabled = notReady || !d.pendingLuckQueue.length || d.player.luck <= 0;
    document.getElementById(`${key}-luck-no`).disabled  = notReady || !d.pendingLuckQueue.length;
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(`${key}-history-summary`);
    const listEl = document.getElementById(`${key}-history-list`);
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('battlesim239.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim239.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim239.history.won') : t('battlesim239.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${t('battlesim239.ui.stamina')} ${h.playerStamina}/${h.playerStaminaMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = document.getElementById(`${key}-log`);
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    document.getElementById(`${key}-player-skill`).value      = d.player.skill;
    document.getElementById(`${key}-player-skillmax`).value   = d.player.skillInitial;
    document.getElementById(`${key}-player-stamina`).value    = Math.min(d.player.stamina, d.player.staminaInitial);
    document.getElementById(`${key}-player-staminamax`).value = d.player.staminaInitial;
    document.getElementById(`${key}-player-luck`).value       = d.player.luck;
    document.getElementById(`${key}-player-luckmax`).value    = d.player.luckInitial;
    document.getElementById(`${key}-player-atkmod`).value     = d.player.attackModifier;
    document.getElementById(`${key}-player-yourdmg`).value    = d.player.yourDamage;
    document.getElementById(`${key}-player-enemydmg`).value   = d.player.enemyDamage;

    const rollBtn = document.getElementById(`${key}-roll`);
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('battlesim239.btn.rolled') : t('battlesim239.btn.roll');

    document.getElementById(`${key}-enemy-pick`).value    = d.enemy.name;
    document.getElementById(`${key}-enemy-skill`).value   = d.enemy.skill;
    document.getElementById(`${key}-enemy-stamina`).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    document.getElementById(`${key}-enemy-staminamax`).value = d.enemy.staminaMax;

    document.getElementById(`${key}-second-toggle`).checked = d.secondEnemy.active;
    document.getElementById(`${key}-second-fields`).style.display = d.secondEnemy.active ? '' : 'none';
    document.getElementById(`${key}-second-name`).value = d.secondEnemy.name;
    document.getElementById(`${key}-second-skill`).value = d.secondEnemy.skill;
    document.getElementById(`${key}-second-stamina`).value = Math.min(d.secondEnemy.stamina, d.secondEnemy.staminaMax);
    document.getElementById(`${key}-second-staminamax`).value = d.secondEnemy.staminaMax;
    document.getElementById(`${key}-second-target-enemy`).checked = d.secondEnemy.target === 'enemy';
    document.getElementById(`${key}-second-target-second`).checked = d.secondEnemy.target === 'second';

    const pendingEl = document.getElementById(`${key}-luck-prompt`);
    pendingEl.style.display = d.pendingLuckQueue.length ? '' : 'none';

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function renderSim239() {
    const overlay = document.getElementById(`${key}-overlay`);
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { closeSim239(); return; }
    _renderAll();
  }

  function openSim239() {
    if (!_data()) {
      showAlert(t('battlesim.no_active_playthrough'));
      return;
    }
    _renderAll();
    document.getElementById(`${key}-overlay`).classList.add('active');
  }

  function closeSim239() {
    document.getElementById(`${key}-overlay`)?.classList.remove('active');
  }

  function setSim239Visible(visible) {
    const btn = document.getElementById(`${key}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closeSim239();
  }

  // ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${id}/enemies`);
      _enemyList = res.ok ? await res.json() : [];
    } catch (_) {
      _enemyList = [];
    }
    return _enemyList;
  }

  function _setupEnemyAutocomplete(inputId, dropdownId, onSelect) {
    const input    = document.getElementById(inputId);
    const dropdown = document.getElementById(dropdownId);
    let matches   = [];
    let activeIdx = -1;

    function closeDropdown() {
      dropdown.classList.remove('open');
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }

    function render(q) {
      const list = _enemyList || [];
      const ql = q.trim().toLowerCase();
      matches = ql ? list.filter(e => e.name.toLowerCase().includes(ql)) : list;
      if (!matches.length) { closeDropdown(); return; }
      dropdown.innerHTML = matches.map((e, i) =>
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('battlesim239.ui.skill')}:${e.attack ?? '?'} ${t('battlesim239.ui.stamina')}:${e.hp ?? '?'}</span></li>`
      ).join('');
      activeIdx = -1;
      dropdown.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }

    function select(enemy) {
      if (!enemy) return;
      input.value = enemy.name;
      onSelect(enemy);
      closeDropdown();
    }

    dropdown.addEventListener('mousedown', e => {
      const li = e.target.closest('li');
      if (!li) return;
      select(matches[+li.dataset.idx]);
      e.preventDefault();
    });

    input.addEventListener('focus', async () => { input.removeAttribute('readonly'); await _loadEnemyList(); render(input.value); });
    input.addEventListener('input', async () => { await _loadEnemyList(); render(input.value); });
    input.addEventListener('blur', () => setTimeout(closeDropdown, 150));
    input.addEventListener('keydown', e => {
      const items = dropdown.querySelectorAll('li');
      if (!items.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, items.length - 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); }
      else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); select(matches[activeIdx]); return; }
      else if (e.key === 'Escape') { closeDropdown(); return; }
      else return;
      items.forEach((li, i) => { li.classList.toggle('ac-active', i === activeIdx); li.setAttribute('aria-selected', String(i === activeIdx)); });
      if (activeIdx >= 0) input.setAttribute('aria-activedescendant', items[activeIdx].id);
      else input.removeAttribute('aria-activedescendant');
      items[activeIdx]?.scrollIntoView({ block: 'nearest' });
    });
  }

  // ── Init ──────────────────────────────────────────────────────────────────────

  function initSim239() {
    const overlay = document.createElement('div');
    overlay.id        = `${key}-overlay`;
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim.title')}</span>
          <button id="${key}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim239.ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${key}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim239.btn.roll')}</button>
              </div>
              ${_numField(t('battlesim239.ui.skill'), `${key}-player-skill`)}
              ${_numField(t('battlesim239.ui.skill_initial'), `${key}-player-skillmax`)}
              ${_numField(t('battlesim239.ui.stamina'), `${key}-player-stamina`)}
              ${_numField(t('battlesim239.ui.stamina_initial'), `${key}-player-staminamax`)}
              ${_numField(t('battlesim239.ui.luck'), `${key}-player-luck`)}
              ${_numField(t('battlesim239.ui.luck_initial'), `${key}-player-luckmax`)}
              ${_numField(t('battlesim239.ui.atkmod'), `${key}-player-atkmod`, true)}
              ${_numField(t('battlesim239.ui.yourdmg'), `${key}-player-yourdmg`)}
              ${_numField(t('battlesim239.ui.enemydmg'), `${key}-player-enemydmg`)}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim239.ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim239.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${key}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${key}-enemy-pick-dropdown">
                  <ul id="${key}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim239.ui.skill'), `${key}-enemy-skill`)}
              ${_numField(t('battlesim239.ui.stamina'), `${key}-enemy-stamina`)}
              ${_numField(t('battlesim239.ui.stamina_max'), `${key}-enemy-staminamax`)}
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${key}-second-toggle" class="inv-edit-check"> ${t('battlesim239.ui.second_toggle')}</label>
              </div>
              <div id="${key}-second-fields" style="display:none">
                <div class="inv-edit-row">
                  <span class="inv-edit-label bsim-stat-label">${t('battlesim239.ui.second_name')}</span>
                  <input id="${key}-second-name" class="inv-edit-input" type="text">
                </div>
                ${_numField(t('battlesim239.ui.skill'), `${key}-second-skill`)}
                ${_numField(t('battlesim239.ui.stamina'), `${key}-second-stamina`)}
                ${_numField(t('battlesim239.ui.stamina_max'), `${key}-second-staminamax`)}
                <div class="inv-edit-row">
                  <span class="inv-edit-label bsim-stat-label">${t('battlesim239.ui.second_target')}</span>
                  <label class="inv-edit-check-label"><input type="radio" name="${key}-second-target" id="${key}-second-target-enemy" checked> ${t('battlesim239.ui.pick')} #1</label>
                  <label class="inv-edit-check-label"><input type="radio" name="${key}-second-target" id="${key}-second-target-second"> ${t('battlesim239.ui.second_name')}</label>
                </div>
              </div>
            </div>
            <div id="${key}-status" class="bsim-status"></div>
            <div id="${key}-luck-prompt" class="inv-edit-row bsim-heal-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim239.btn.luck_prompt')}</span>
              <button id="${key}-luck-yes" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim239.btn.luck_yes')}</button>
              <button id="${key}-luck-no" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim239.btn.luck_no')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${key}-round" class="inv-add-btn bsim-action-primary">${t('battlesim239.btn.round')}</button>
              <button id="${key}-reset" class="inv-add-btn">${t('battlesim239.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history">
              <summary id="${key}-history-summary">${t('battlesim239.history.summary', { n: 0 })}</summary>
              <div id="${key}-history-list" class="bsim-history-list"></div>
            </details>
            <div id="${key}-log" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = `${key}-btn`;
    btn.innerHTML     = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', openSim239);
    document.getElementById(`${key}-close`).addEventListener('click', closeSim239);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim239(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${key}-overlay`),
      open:  openSim239,
      close: closeSim239,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim239();
    });

    document.getElementById(`${key}-round`).addEventListener('click', _runRound);
    document.getElementById(`${key}-reset`).addEventListener('click', _resetBattle);
    document.getElementById(`${key}-luck-yes`).addEventListener('click', _testLuck);
    document.getElementById(`${key}-luck-no`).addEventListener('click', _skipLuck);

    document.getElementById(`${key}-roll`).addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.skillInitial   = _roll1d6() + 6;
      d.player.staminaInitial = _roll2d6() + 12;
      d.player.luckInitial    = _roll1d6() + 6;
      d.player.skill   = d.player.skillInitial;
      d.player.stamina = d.player.staminaInitial;
      d.player.luck    = d.player.luckInitial;
      d.rolled = true;
      _appendLog(d, t('battlesim239.log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial }));
      saveState();
      _renderAll();
    });

    document.getElementById(`${key}-enemy-pick`).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemy.name = e.target.value;
      saveState();
    });

    document.getElementById(`${key}-second-toggle`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.secondEnemy.active = e.target.checked;
      if (!d.secondEnemy.active) {
        d.secondEnemy.name = '';
        d.secondEnemy.skill = 0;
        d.secondEnemy.stamina = 0;
        d.secondEnemy.staminaMax = 0;
      }
      saveState();
      _renderInputs();
    });

    document.getElementById(`${key}-second-name`).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.secondEnemy.name = e.target.value;
      saveState();
    });

    overlay.querySelectorAll(`input[name="${key}-second-target"]`).forEach(radio => {
      radio.addEventListener('change', () => {
        const d = _data();
        if (!d) return;
        d.secondEnemy.target = document.getElementById(`${key}-second-target-second`).checked ? 'second' : 'enemy';
        saveState();
      });
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [`${key}-player-skill`]:      ['player', 'skill'],
      [`${key}-player-skillmax`]:   ['player', 'skillInitial'],
      [`${key}-player-stamina`]:    ['player', 'stamina'],
      [`${key}-player-staminamax`]: ['player', 'staminaInitial'],
      [`${key}-player-luck`]:       ['player', 'luck'],
      [`${key}-player-luckmax`]:    ['player', 'luckInitial'],
      [`${key}-player-atkmod`]:     ['player', 'attackModifier'],
      [`${key}-player-yourdmg`]:    ['player', 'yourDamage'],
      [`${key}-player-enemydmg`]:   ['player', 'enemyDamage'],
      [`${key}-enemy-skill`]:       ['enemy', 'skill'],
      [`${key}-enemy-stamina`]:     ['enemy', 'stamina'],
      [`${key}-enemy-staminamax`]:  ['enemy', 'staminaMax'],
      [`${key}-second-skill`]:      ['secondEnemy', 'skill'],
      [`${key}-second-stamina`]:    ['secondEnemy', 'stamina'],
      [`${key}-second-staminamax`]: ['secondEnemy', 'staminaMax'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      val = id === `${key}-player-atkmod` ? Number(val) : Math.max(0, val);
      if (id === `${key}-player-skill`) val = Math.min(val, d.player.skillInitial);
      if (id === `${key}-player-stamina`) val = Math.min(val, d.player.staminaInitial);
      if (id === `${key}-player-luck`) val = Math.min(val, d.player.luckInitial);
      if (id === `${key}-enemy-stamina`) val = Math.min(val, d.enemy.staminaMax);
      if (id === `${key}-second-stamina`) val = Math.min(val, d.secondEnemy.staminaMax);
      d[map[0]][map[1]] = val;
      if (id === `${key}-player-skillmax`) d.player.skill = Math.min(d.player.skill, val);
      if (id === `${key}-player-staminamax`) d.player.stamina = Math.min(d.player.stamina, val);
      if (id === `${key}-player-luckmax`) d.player.luck = Math.min(d.player.luck, val);
      if (id === `${key}-enemy-staminamax`) d.enemy.stamina = Math.min(d.enemy.stamina, val);
      if (id === `${key}-second-staminamax`) d.secondEnemy.stamina = Math.min(d.secondEnemy.stamina, val);
      saveState();
      _renderInputs();
    }
    overlay.querySelectorAll(`.inv-qty-input[id^="${key}-"]`).forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      const allowNegative = input.id === `${key}-player-atkmod`;
      input.addEventListener('input', () => {
        const raw = String(input.value).replace(allowNegative ? /[^0-9-]/g : /[^0-9]/g, '');
        if (raw !== input.value) input.value = raw;
        _applyField(input.id, Number(raw) || 0);
      });
    });
    overlay.querySelectorAll(`.inv-qty-btn[data-id^="${key}-"]`).forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const input = document.getElementById(btnEl.dataset.id);
        if (!input || !FIELD_MAP[btnEl.dataset.id]) return;
        const allowNegative = btnEl.dataset.id === `${key}-player-atkmod`;
        const next = (allowNegative ? Math.max(-99, Number(input.value) || 0) : Math.max(0, Number(input.value) || 0)) + Number(btnEl.dataset.delta);
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete(`${key}-enemy-pick`, `${key}-enemy-pick-dropdown`, enemy => {
      const d = _data();
      if (!d) return;
      d.enemy.name = enemy.name;
      if (enemy.attack != null) d.enemy.skill = enemy.attack;
      if (enemy.hp != null)     { d.enemy.stamina = enemy.hp; d.enemy.staminaMax = enemy.hp; }
      d.roundsThisBattle = 0;
      d.pendingLuckQueue = [];
      _resetEncounterKnobs(d);
      saveState();
      _renderAll();
    });
  }

  function _numField(label, id, allowNegative) {

    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <div class="inv-qty-wrap">
          <button class="inv-qty-btn" data-id="${id}" data-delta="-1">−</button>
          <input id="${id}" class="inv-edit-input inv-qty-input" type="text" inputmode="${allowNegative ? 'text' : 'numeric'}">
          <button class="inv-qty-btn" data-id="${id}" data-delta="1">+</button>
        </div>
      </div>`;
  }

  return { init: initSim239, render: renderSim239, setVisible: setSim239Visible };
}

export const { init, render, setVisible } = createLichLordPanel(definition);
export { init as initSim239, render as renderSim239, setVisible as setSim239Visible };
