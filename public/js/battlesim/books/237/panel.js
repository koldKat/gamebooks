import { definition } from './definition.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';

// Battle Simulator (Master of Chaos, book 237)
// Fighting Fantasy: opposed 2d6 + SKILL; ties miss, normal wounds cost 2 STAMINA.
// Luck modifies a landed hit; narrative bonuses and unmodeled effects are entered manually.

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

export function createMasterOfChaosPanel({ id, stateKey, i18nPrefix }) {
  const field = name => `${stateKey}-${name}`;
  const t = (key, values) => translate(key.replace(/^battlesim237\./, `${i18nPrefix}.`), values);
  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({
    SVG_SKULL, SVG_TROPHY, _appendLog, _bothAlive, _checkBattleEnd, _continueAt,
    _data, _encounterRoundHazard, _enemyName, _enemyNameSafe, _notReady,
    _recordOutcome, _renderAll, _resetEncounterKnobs, _roll1d6, _roll2d6,
    _runThreeWayRound, _secondName, _secondNameSafe, _singleStrike,
    currentPlaythrough, escapeHtml, saveState, t,
  });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext, stateKey);
  const { _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _secondName, _secondNameSafe, _resetEncounterKnobs, _useEncounter, _bothAlive, _runRound, _runThreeWayRound, _checkBattleEnd, _testLuck, _skipLuck, _resetBattle, _continueAt, _singleStrike, _encounterRoundHazard } = createCombat(simulatorContext);
  // END SIMULATOR WIRING

  // ── Combat ───────────────────────────────────────────────────────────────────

  // For simultaneous pairs, the highest Attack Strength among all three fighters lands a hit.

  // Test Your Luck after a hit lands: costs 1 LUCK regardless of outcome.

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(field('status'));
    if (!d || !el) return;
    const notReady = _notReady(d);
    const hasEnemy = d.enemy.staminaMax > 0;
    const encounter = d.encounter;
    const enemyDead = hasEnemy && d.enemy.stamina <= 0 && (!d.secondEnemy.active || d.secondEnemy.stamina <= 0);
    if (notReady)              el.innerHTML = t('battlesim237.status.not_ready');
    else if (d.player.stamina <= 0) el.innerHTML = t('battlesim237.status.fallen', { skull: SVG_SKULL });
    else if (encounter?.destination) el.textContent = t('battlesim237.status.continue', { section: encounter.destination });
    else if (enemyDead)        el.innerHTML = t('battlesim237.status.victory', { trophy: SVG_TROPHY });
    else                       el.innerHTML = '';
    const over = notReady || !hasEnemy || d.player.stamina <= 0 || enemyDead || encounter?.finished || encounter?.destination ||
      (encounter?.rules.options?.length && !encounter.option);
    document.getElementById(field('round')).disabled = over || !!d.pendingLuckQueue.length;
    document.getElementById(field('luck-yes')).disabled = notReady || !d.pendingLuckQueue.length || d.player.luck <= 0;
    document.getElementById(field('luck-no')).disabled  = notReady || !d.pendingLuckQueue.length;
  }

  function _setupLocked(d) {
    return Boolean(d.encounter && d.roundsThisBattle > 0 && !d.encounter.destination &&
      !d.encounter.finished && _bothAlive(d));
  }

  function _renderEncounter(d) {
    const encounter = d.encounter;
    const rules = encounter?.rules;
    const overlay = document.getElementById(field('overlay'));
    const locked = _setupLocked(d);
    const note = document.getElementById(field('encounter-note'));
    note.textContent = rules?.note || '';
    note.hidden = !rules?.note;
    for (const button of overlay.querySelectorAll('[data-encounter-option]')) {
      button.hidden = !rules?.options?.some(option => option.key === button.dataset.encounterOption);
      button.disabled = locked;
      button.setAttribute('aria-pressed', String(encounter?.option === button.dataset.encounterOption));
    }
    for (const control of overlay.querySelectorAll('.inv-qty-input,.inv-qty-btn')) {
      const fixed = rules?.subdueConsecutive && [field('enemy-stamina'), field('enemy-staminamax')].includes(control.dataset.id || control.id);
      control.disabled = locked || Boolean(fixed);
    }
    document.getElementById(field('enemy-pick')).disabled = locked;
    document.getElementById(field('second-toggle')).disabled = locked || Boolean(rules?.pair || rules?.ally);
    document.getElementById(field('second-name')).disabled = locked;
    for (const target of overlay.querySelectorAll(`input[name="${field('second-target')}"]`)) {
      target.disabled = rules?.mode === 'sequential';
    }
    const withdraw = document.getElementById(field('withdraw'));
    withdraw.hidden = !rules?.withdrawSection;
    withdraw.disabled = !d.rolled || d.player.stamina <= 0 || Boolean(encounter?.destination || encounter?.finished);
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(field('history-summary'));
    const listEl = document.getElementById(field('history-list'));
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('battlesim237.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim237.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim237.history.won') : t('battlesim237.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
      <span class="bsim-history-meta">${t('battlesim237.ui.stamina')} ${h.playerStamina}/${h.playerStaminaMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = document.getElementById(field('log'));
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    document.getElementById(field('player-skill')).value      = d.player.skill;
    document.getElementById(field('player-skillmax')).value   = d.player.skillInitial;
    document.getElementById(field('player-stamina')).value    = Math.min(d.player.stamina, d.player.staminaInitial);
    document.getElementById(field('player-staminamax')).value = d.player.staminaInitial;
    document.getElementById(field('player-luck')).value       = d.player.luck;
    document.getElementById(field('player-luckmax')).value    = d.player.luckInitial;
    document.getElementById(field('player-atkmod')).value     = d.player.attackModifier;
    document.getElementById(field('player-yourdmg')).value    = d.player.yourDamage;
    document.getElementById(field('player-enemydmg')).value   = d.player.enemyDamage;

    const rollBtn = document.getElementById(field('roll'));
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('battlesim237.btn.rolled') : t('battlesim237.btn.roll');

    document.getElementById(field('enemy-pick')).value    = d.enemy.name;
    document.getElementById(field('enemy-skill')).value   = d.enemy.skill;
    document.getElementById(field('enemy-stamina')).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    document.getElementById(field('enemy-staminamax')).value = d.enemy.staminaMax;

    document.getElementById(field('second-toggle')).checked = d.secondEnemy.active;
    document.getElementById(field('second-fields')).style.display = d.secondEnemy.active ? '' : 'none';
    document.getElementById(field('second-name')).value = d.secondEnemy.name;
    document.getElementById(field('second-skill')).value = d.secondEnemy.skill;
    document.getElementById(field('second-stamina')).value = Math.min(d.secondEnemy.stamina, d.secondEnemy.staminaMax);
    document.getElementById(field('second-staminamax')).value = d.secondEnemy.staminaMax;
    document.getElementById(field('second-target-enemy')).checked = d.secondEnemy.target === 'enemy';
    document.getElementById(field('second-target-second')).checked = d.secondEnemy.target === 'second';

    const pendingEl = document.getElementById(field('luck-prompt'));
    pendingEl.style.display = d.pendingLuckQueue.length ? '' : 'none';

    _renderEncounter(d);
    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function renderSim237() {
    const overlay = document.getElementById(field('overlay'));
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { closeSim237(); return; }
    _renderAll();
  }

  function openSim237() {
    if (!_data()) {
      showAlert(t('battlesim237.status.no_active'));
      return;
    }
    _renderAll();
    document.getElementById(field('overlay')).classList.add('active');
  }

  function closeSim237() {
    document.getElementById(field('overlay'))?.classList.remove('active');
  }

  function setSim237Visible(visible) {
    const btn = document.getElementById(field('btn'));
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closeSim237();
  }

  // ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${id}/enemies`);
      if (res.ok) _enemyList = await res.json();
    } catch (_) {
      return [];
    }
    return _enemyList ?? [];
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
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${e.stats?.masterOfChaos?.section ? `§${escapeHtml(String(e.stats.masterOfChaos.section))} · ` : ''}${t('battlesim237.ui.skill')}: ${e.attack ?? '?'} · ${t('battlesim237.ui.stamina')}: ${e.hp ?? '–'}</span></li>`
      ).join('');
      activeIdx = -1;
      dropdown.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }

    function select(enemy) {
      if (!enemy || input.disabled) return;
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

  function initSim237() {
    const overlay = document.createElement('div');
    overlay.id        = field('overlay');
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim237.ui.title')}</span>
          <button id="${field('close')}" class="inv-close-btn" aria-label="${t('battlesim237.btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim237.ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${field('roll')}" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim237.btn.roll')}</button>
              </div>
              ${_numField(t('battlesim237.ui.skill'), field('player-skill'))}
              ${_numField(t('battlesim237.ui.skill_initial'), field('player-skillmax'))}
              ${_numField(t('battlesim237.ui.stamina'), field('player-stamina'))}
              ${_numField(t('battlesim237.ui.stamina_initial'), field('player-staminamax'))}
              ${_numField(t('battlesim237.ui.luck'), field('player-luck'))}
              ${_numField(t('battlesim237.ui.luck_initial'), field('player-luckmax'))}
              ${_numField(t('battlesim237.ui.atkmod'), field('player-atkmod'), true)}
              ${_numField(t('battlesim237.ui.yourdmg'), field('player-yourdmg'))}
              ${_numField(t('battlesim237.ui.enemydmg'), field('player-enemydmg'))}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim237.ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim237.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${field('enemy-pick')}" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${field('enemy-pick-dropdown')}">
                  <ul id="${field('enemy-pick-dropdown')}" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim237.ui.skill'), field('enemy-skill'))}
              ${_numField(t('battlesim237.ui.stamina'), field('enemy-stamina'))}
              ${_numField(t('battlesim237.ui.stamina_max'), field('enemy-staminamax'))}
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${field('second-toggle')}" class="inv-edit-check"> ${t('battlesim237.ui.second_toggle')}</label>
              </div>
              <div id="${field('second-fields')}" style="display:none">
                <div class="inv-edit-row">
                  <span class="inv-edit-label bsim-stat-label">${t('battlesim237.ui.second_name')}</span>
                  <input id="${field('second-name')}" class="inv-edit-input" type="text">
                </div>
                ${_numField(t('battlesim237.ui.skill'), field('second-skill'))}
                ${_numField(t('battlesim237.ui.stamina'), field('second-stamina'))}
                ${_numField(t('battlesim237.ui.stamina_max'), field('second-staminamax'))}
                <div class="inv-edit-row">
                  <span class="inv-edit-label bsim-stat-label">${t('battlesim237.ui.second_target')}</span>
                  <label class="inv-edit-check-label"><input type="radio" name="${field('second-target')}" id="${field('second-target-enemy')}" checked> ${t('battlesim237.ui.pick')} #1</label>
                  <label class="inv-edit-check-label"><input type="radio" name="${field('second-target')}" id="${field('second-target-second')}"> ${t('battlesim237.ui.second_name')}</label>
                </div>
              </div>
            </div>
          <div id="${field('encounter-note')}" class="bsim-status" hidden></div>
          <div class="inv-edit-row">
            ${['parakeet-skill', 'parakeet-damage', 'darkness', 'blindsight'].map(key =>
              `<button class="inv-edit-done" type="button" data-encounter-option="${key}" aria-pressed="false" hidden>${t('battlesim237.option.' + key)}</button>`).join('')}
          </div>
            <div id="${field('status')}" class="bsim-status"></div>
            <div id="${field('luck-prompt')}" class="inv-edit-row bsim-heal-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim237.btn.luck_prompt')}</span>
              <button id="${field('luck-yes')}" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim237.btn.luck_yes')}</button>
              <button id="${field('luck-no')}" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim237.btn.luck_no')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${field('round')}" class="inv-add-btn bsim-action-primary">${t('battlesim237.btn.round')}</button>
            <button id="${field('withdraw')}" class="inv-add-btn" type="button" hidden>${t('battlesim237.btn.withdraw')}</button>
              <button id="${field('reset')}" class="inv-add-btn">${t('battlesim237.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history">
              <summary id="${field('history-summary')}">${t('battlesim237.history.summary', { n: 0 })}</summary>
              <div id="${field('history-list')}" class="bsim-history-list"></div>
            </details>
            <div id="${field('log')}" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = field('btn');
    btn.innerHTML     = shortcutLabel(t('battlesim237.ui.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', openSim237);
    document.getElementById(field('close')).addEventListener('click', closeSim237);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim237(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== field('overlay')),
      open:  openSim237,
      close: closeSim237,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim237();
    });

    document.getElementById(field('round')).addEventListener('click', _runRound);
    document.getElementById(field('withdraw')).addEventListener('click', () => {
      const d = _data();
      const section = d?.encounter?.rules.withdrawSection;
      if (!section || !d.rolled || d.encounter.destination || d.encounter.finished || d.player.stamina <= 0) return;
      _continueAt(d, section);
      saveState();
      _renderAll();
    });
    document.getElementById(field('reset')).addEventListener('click', _resetBattle);
    document.getElementById(field('luck-yes')).addEventListener('click', _testLuck);
    document.getElementById(field('luck-no')).addEventListener('click', _skipLuck);
    for (const button of overlay.querySelectorAll('[data-encounter-option]')) {
      button.addEventListener('click', () => {
        const d = _data();
        const option = d?.encounter?.rules.options?.find(value => value.key === button.dataset.encounterOption);
        if (!option || _setupLocked(d)) return;
        d.encounter.option = option.key;
        d.player.attackModifier = option.attackModifier ?? 0;
        saveState();
        _renderInputs();
      });
    }

    document.getElementById(field('roll')).addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.skillInitial   = _roll1d6() + 6;
      d.player.staminaInitial = _roll2d6() + 12;
      d.player.luckInitial    = _roll1d6() + 6;
      d.player.skill   = d.player.skillInitial;
      d.player.stamina = d.player.staminaInitial;
      d.player.luck    = d.player.luckInitial;
      d.rolled = true;
      _appendLog(d, t('battlesim237.log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial }));
      saveState();
      _renderAll();
    });

    document.getElementById(field('enemy-pick')).addEventListener('input', e => {
      const d = _data();
      if (!d || _setupLocked(d)) return;
      if (d.encounter) _resetEncounterKnobs(d);
      d.enemy.name = e.target.value;
      saveState();
    });

    document.getElementById(field('second-toggle')).addEventListener('change', e => {
      const d = _data();
      if (!d || _setupLocked(d) || d.encounter?.rules.pair || d.encounter?.rules.ally) return;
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

    document.getElementById(field('second-name')).addEventListener('input', e => {
      const d = _data();
      if (!d || _setupLocked(d)) return;
      d.secondEnemy.name = e.target.value;
      saveState();
    });

    overlay.querySelectorAll(`input[name="${field('second-target')}"]`).forEach(radio => {
      radio.addEventListener('change', () => {
        const d = _data();
        if (!d) return;
        d.secondEnemy.target = document.getElementById(field('second-target-second')).checked ? 'second' : 'enemy';
        saveState();
      });
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [field('player-skill')]:      ['player', 'skill'],
      [field('player-skillmax')]:   ['player', 'skillInitial'],
      [field('player-stamina')]:    ['player', 'stamina'],
      [field('player-staminamax')]: ['player', 'staminaInitial'],
      [field('player-luck')]:       ['player', 'luck'],
      [field('player-luckmax')]:    ['player', 'luckInitial'],
      [field('player-atkmod')]:     ['player', 'attackModifier'],
      [field('player-yourdmg')]:    ['player', 'yourDamage'],
      [field('player-enemydmg')]:   ['player', 'enemyDamage'],
      [field('enemy-skill')]:       ['enemy', 'skill'],
      [field('enemy-stamina')]:     ['enemy', 'stamina'],
      [field('enemy-staminamax')]:  ['enemy', 'staminaMax'],
      [field('second-skill')]:      ['secondEnemy', 'skill'],
      [field('second-stamina')]:    ['secondEnemy', 'stamina'],
      [field('second-staminamax')]: ['secondEnemy', 'staminaMax'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d || _setupLocked(d)) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      val = id === field('player-atkmod') ? Number(val) : Math.max(0, val);
      if (id === field('player-skill')) val = Math.min(val, d.player.skillInitial);
      if (id === field('player-stamina')) val = Math.min(val, d.player.staminaInitial);
      if (id === field('player-luck')) val = Math.min(val, d.player.luckInitial);
      if (id === field('enemy-stamina')) val = Math.min(val, d.enemy.staminaMax);
      if (id === field('second-stamina')) val = Math.min(val, d.secondEnemy.staminaMax);
      d[map[0]][map[1]] = val;
      if (id === field('player-skillmax')) d.player.skill = Math.min(d.player.skill, val);
      if (id === field('player-staminamax')) d.player.stamina = Math.min(d.player.stamina, val);
      if (id === field('player-luckmax')) d.player.luck = Math.min(d.player.luck, val);
      if (id === field('enemy-staminamax')) d.enemy.stamina = Math.min(d.enemy.stamina, val);
      if (id === field('second-staminamax')) d.secondEnemy.stamina = Math.min(d.secondEnemy.stamina, val);
      saveState();
      _renderInputs();
    }
    overlay.querySelectorAll(`.inv-qty-input[id^="${stateKey}-"]`).forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      const allowNegative = input.id === field('player-atkmod');
      input.addEventListener('input', () => {
        const raw = String(input.value).replace(allowNegative ? /[^0-9-]/g : /[^0-9]/g, '');
        if (raw !== input.value) input.value = raw;
        _applyField(input.id, Number(raw) || 0);
      });
    });
    overlay.querySelectorAll(`.inv-qty-btn[data-id^="${stateKey}-"]`).forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const input = document.getElementById(btnEl.dataset.id);
        if (!input || !FIELD_MAP[btnEl.dataset.id]) return;
        const allowNegative = btnEl.dataset.id === field('player-atkmod');
        const next = (allowNegative ? Math.max(-99, Number(input.value) || 0) : Math.max(0, Number(input.value) || 0)) + Number(btnEl.dataset.delta);
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete(field('enemy-pick'), field('enemy-pick-dropdown'), enemy => {
      const d = _data();
      if (!d || _setupLocked(d)) return;
      _useEncounter(d, enemy);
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

  return { init: initSim237, render: renderSim237, setVisible: setSim237Visible };
}

export const { init, render, setVisible } = createMasterOfChaosPanel(definition);
export { init as initSim237, render as renderSim237, setVisible as setSim237Visible };
