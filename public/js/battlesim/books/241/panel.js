import { definition, MAX_PROVISIONS, PROVISIONS_HEAL } from './definition.js';
import { createState, isSpectralFightActive, setupSpectralEncounter } from './state.js';
import { createCombat } from './combat.js';
import { createEffects } from './effects.js';

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

export function createSpectralStalkersPanel(book = definition) {
  const { stateKey, i18nPrefix } = book;
  const t = (key, values) => translate(
    key.startsWith('battlesim241.') ? i18nPrefix + key.slice('battlesim241'.length) : key,
    values,
  );

  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, MAX_PROVISIONS, PROVISIONS_HEAL, SVG_SKULL, SVG_TROPHY, _appendLog, _data, _eatProvisions, _enemyList, _enemyName, _enemyNameSafe, _loadEnemyList, _notReady, _numField, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _renderStatus, _resetBattle, _roll1d6, _roll2d6, _runRound, _setupEnemyAutocomplete, _skipLuck, _testLuck, _useSerpentLuck, apiFetch, closeSim241, stateKey, currentPlaythrough, escapeHtml, getPlayBtnRow, initSim241, openSim241, registerPanelShortcut, renderSim241, saveState, setSim241Visible, shortcutLabel, showAlert, t });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext);
  const { _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _runRound, _testLuck, _skipLuck, _resetBattle, _useSerpentLuck } = createCombat(simulatorContext);
  const { _eatProvisions } = createEffects(simulatorContext);
  // END SIMULATOR WIRING
  // Battle Simulator (Spectral Stalkers, book 241)
  // Fighting Fantasy: opposed 2d6 + SKILL; ties miss, normal wounds cost 2 STAMINA.
  // Luck modifies a landed hit; narrative bonuses and unmodeled effects are entered manually.

  // ── Combat ───────────────────────────────────────────────────────────────────

  // Luck costs 1: own hits become 4/1 damage; incoming hits become 1/3 damage (lucky/unlucky).

  // ── Provisions ───────────────────────────────────────────────────────────────

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(`${stateKey}-status`);
    if (!d || !el) return;
    const notReady = _notReady(d);
    const rule = d.encounter?.rule;
    const hasEnemy = d.enemy.staminaMax > 0 || rule === 'grappler' || rule === 'logic-dog';
    const defeated = rule === 'grappler' ? d.enemy.skill <= 0 : rule !== 'logic-dog' && d.enemy.stamina <= 0;
    if (notReady)                                    el.innerHTML = t('battlesim241.status.not_ready');
    else if (d.player.stamina <= 0)                   el.innerHTML = `${SVG_SKULL} ${t('battlesim241.status.fallen')}`;
    else if (d.result === 'stopped')                   el.textContent = t('battlesim241.status.stopped');
    else if (d.result === 'loss')                      el.innerHTML = `${SVG_SKULL} ${t('battlesim241.status.lost_bout')}`;
    else if (d.result === 'win' || hasEnemy && defeated && !d.pendingLuck) el.innerHTML = `${SVG_TROPHY} ${t('battlesim241.status.victory')}`;
    else                                               el.innerHTML = '';
    const over = notReady || d.player.stamina <= 0 || !hasEnemy || defeated || !!d.result;
    document.getElementById(`${stateKey}-round`).disabled = over || !!d.pendingLuck;
    document.getElementById(`${stateKey}-luck-yes`).disabled = notReady || !d.pendingLuck || d.player.luck <= 0;
    document.getElementById(`${stateKey}-luck-no`).disabled  = notReady || !d.pendingLuck;
    document.getElementById(`${stateKey}-provisions`).disabled =
      notReady || d.player.provisionsLeft <= 0 || d.player.stamina >= d.player.staminaInitial ||
      d.player.stamina <= 0 || isSpectralFightActive(d);
    const serpentLuck = document.getElementById(`${stateKey}-serpent-luck`);
    serpentLuck.hidden = rule !== 'acid';
    serpentLuck.disabled = over || d.player.luck <= 0;
    for (const field of document.getElementById(`${stateKey}-overlay`).querySelectorAll('[data-combat-setup]')) {
      field.disabled = isSpectralFightActive(d) || (!!d.encounter && field.dataset.combatSetup === 'enemy');
    }
    document.getElementById(`${stateKey}-humanoid`).disabled = isSpectralFightActive(d) || !d.player.carriesHarp;
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(`${stateKey}-history-summary`);
    const listEl = document.getElementById(`${stateKey}-history-list`);
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('battlesim241.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim241.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim241.history.won') : t('battlesim241.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${t('battlesim241.ui.stamina')} ${h.playerStamina}/${h.playerStaminaMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = document.getElementById(`${stateKey}-log`);
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    document.getElementById(`${stateKey}-player-skill`).value      = d.player.skill;
    document.getElementById(`${stateKey}-player-skillmax`).value   = d.player.skillInitial;
    document.getElementById(`${stateKey}-player-stamina`).value    = Math.min(d.player.stamina, d.player.staminaInitial);
    document.getElementById(`${stateKey}-player-staminamax`).value = d.player.staminaInitial;
    document.getElementById(`${stateKey}-player-luck`).value       = d.player.luck;
    document.getElementById(`${stateKey}-player-luckmax`).value    = d.player.luckInitial;

    const rollBtn = document.getElementById(`${stateKey}-roll`);
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('battlesim241.btn.rolled') : t('battlesim241.btn.roll');

    document.getElementById(`${stateKey}-provisions-left`).value = d.player.provisionsLeft;
    document.getElementById(`${stateKey}-heated-sword`).checked = !!d.player.heatedSword;
    document.getElementById(`${stateKey}-harp`).checked = !!d.player.carriesHarp;
    document.getElementById(`${stateKey}-humanoid`).checked = !!d.humanoidOpponent;

    document.getElementById(`${stateKey}-enemy-pick`).value = d.encounter ?
      `${d.enemy.name} (§${d.encounter.section})` : d.enemy.name;
    document.getElementById(`${stateKey}-enemy-skill`).value   = d.enemy.skill;
    document.getElementById(`${stateKey}-enemy-stamina`).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    document.getElementById(`${stateKey}-enemy-staminamax`).value = d.enemy.staminaMax;
    const rule = d.encounter?.rule;
    for (const stat of ['stamina', 'staminamax']) {
      document.getElementById(`${stateKey}-enemy-${stat}`).closest('.inv-edit-row').hidden =
        rule === 'grappler' || rule === 'logic-dog';
    }
    const group = document.getElementById(`${stateKey}-group`);
    group.textContent = d.opponents?.length > 1 ?
      d.opponents.map((enemy, index) => {
        const current = index === d.opponentIndex ? d.enemy : enemy;
        return `${current.name}: ${current.stamina}/${current.staminaMax}`;
      }).join(' · ') : '';
    group.hidden = !group.textContent;

    const pendingEl = document.getElementById(`${stateKey}-luck-prompt`);
    pendingEl.style.display = d.pendingLuck ? '' : 'none';

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function renderSim241() {
    const overlay = document.getElementById(`${stateKey}-overlay`);
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { closeSim241(); return; }
    _renderAll();
  }

  function openSim241() {
    if (!_data()) {
      showAlert(t('battlesim.no_active_playthrough'));
      return;
    }
    _renderAll();
    document.getElementById(`${stateKey}-overlay`).classList.add('active');
  }

  function closeSim241() {
    document.getElementById(`${stateKey}-overlay`)?.classList.remove('active');
  }

  function setSim241Visible(visible) {
    const btn = document.getElementById(`${stateKey}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closeSim241();
  }

  // ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${book.id}/enemies`);
      if (!res.ok) return [];
      _enemyList = (await res.json()).filter(row => !row.stats?.spectralEncounter?.slot);
    } catch (_) {
      return [];
    }
    return _enemyList;
  }

  function _setupEnemyAutocomplete() {
    const input    = document.getElementById(`${stateKey}-enemy-pick`);
    const dropdown = document.getElementById(`${stateKey}-enemy-pick-dropdown`);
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
        `<li role="option" id="${stateKey}-enemy-pick-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('battlesim241.ui.skill')}: ${e.attack ?? '–'} · ${t('battlesim241.ui.stamina')}: ${e.hp ?? '–'}</span></li>`
      ).join('');
      activeIdx = -1;
      dropdown.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }

    function select(enemy) {
      const d = _data();
      if (!d || !enemy || isSpectralFightActive(d)) return;
      setupSpectralEncounter(d, enemy);
      closeDropdown();
      saveState();
      _renderAll();
    }

    dropdown.addEventListener('mousedown', e => {
      const li = e.target.closest('li');
      if (!li) return;
      select(matches[+li.dataset.idx]);
      e.preventDefault();
    });

    input.addEventListener('focus', async () => { input.removeAttribute('readonly'); await _loadEnemyList(); render(''); });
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

  function initSim241() {
    const overlay = document.createElement('div');
    overlay.id        = `${stateKey}-overlay`;
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim.title')}</span>
          <button id="${stateKey}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim241.ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${stateKey}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim241.btn.roll')}</button>
              </div>
              ${_numField(t('battlesim241.ui.skill'), `${stateKey}-player-skill`)}
              ${_numField(t('battlesim241.ui.skill_initial'), `${stateKey}-player-skillmax`)}
              ${_numField(t('battlesim241.ui.stamina'), `${stateKey}-player-stamina`)}
              ${_numField(t('battlesim241.ui.stamina_initial'), `${stateKey}-player-staminamax`)}
              ${_numField(t('battlesim241.ui.luck'), `${stateKey}-player-luck`)}
              ${_numField(t('battlesim241.ui.luck_initial'), `${stateKey}-player-luckmax`)}
              <div class="inv-edit-row bsim-ae-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim241.ui.provisions')}</span>
                <input id="${stateKey}-provisions-left" data-combat-setup="player" aria-label="${t('battlesim241.ui.provisions')}"
                  class="inv-edit-input inv-qty-input" type="number" min="0" step="1">
                <button id="${stateKey}-provisions" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim241.btn.provisions_eat', { n: PROVISIONS_HEAL })}</button>
              </div>
              <label class="inv-edit-row"><input id="${stateKey}-heated-sword" data-combat-setup="player" type="checkbox">
                ${t('battlesim241.ui.heated_sword')}</label>
              <label class="inv-edit-row"><input id="${stateKey}-harp" data-combat-setup="player" type="checkbox">
                ${t('battlesim241.ui.harp')}</label>
              <label class="inv-edit-row"><input id="${stateKey}-humanoid" data-combat-setup="player" type="checkbox">
                ${t('battlesim241.ui.humanoid')}</label>
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim241.ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim241.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${stateKey}-enemy-pick" data-combat-setup="player" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                  <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim241.ui.skill'), `${stateKey}-enemy-skill`)}
              ${_numField(t('battlesim241.ui.stamina'), `${stateKey}-enemy-stamina`)}
              ${_numField(t('battlesim241.ui.stamina_max'), `${stateKey}-enemy-staminamax`)}
              <div id="${stateKey}-group" class="bsim-status" hidden></div>
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div id="${stateKey}-luck-prompt" class="inv-edit-row bsim-heal-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim241.btn.luck_prompt')}</span>
              <button id="${stateKey}-luck-yes" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim241.btn.luck_yes')}</button>
              <button id="${stateKey}-luck-no" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim241.btn.luck_no')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${t('battlesim241.btn.round')}</button>
              <button id="${stateKey}-serpent-luck" class="inv-add-btn" hidden>${t('battlesim241.btn.serpent_luck')}</button>
              <button id="${stateKey}-reset" class="inv-add-btn">${t('battlesim241.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history" open>
              <summary id="${stateKey}-history-summary">${t('battlesim241.history.summary', { n: 0 })}</summary>
              <div id="${stateKey}-history-list" class="bsim-history-list"></div>
            </details>
            <div id="${stateKey}-log" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = `${stateKey}-btn`;
    btn.innerHTML     = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', openSim241);
    document.getElementById(`${stateKey}-close`).addEventListener('click', closeSim241);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim241(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${stateKey}-overlay`),
      open:  openSim241,
      close: closeSim241,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim241();
    });

    document.getElementById(`${stateKey}-round`).addEventListener('click', _runRound);
    document.getElementById(`${stateKey}-reset`).addEventListener('click', _resetBattle);
    document.getElementById(`${stateKey}-luck-yes`).addEventListener('click', _testLuck);
    document.getElementById(`${stateKey}-luck-no`).addEventListener('click', _skipLuck);
    document.getElementById(`${stateKey}-provisions`).addEventListener('click', _eatProvisions);
    document.getElementById(`${stateKey}-serpent-luck`).addEventListener('click', _useSerpentLuck);
    for (const [id, key] of [['heated-sword', 'heatedSword'], ['harp', 'carriesHarp'], ['humanoid', 'humanoidOpponent']]) {
      document.getElementById(`${stateKey}-${id}`).addEventListener('change', event => {
        const d = _data();
        if (!d || isSpectralFightActive(d)) return;
        const target = id === 'humanoid' ? d : d.player;
        target[key] = event.target.checked;
        saveState();
        _renderInputs();
      });
    }

    document.getElementById(`${stateKey}-roll`).addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.skillInitial   = _roll1d6() + 6;
      d.player.staminaInitial = _roll2d6() + 12;
      d.player.luckInitial    = _roll1d6() + 6;
      d.player.skill   = d.player.skillInitial;
      d.player.stamina = d.player.staminaInitial;
      d.player.luck    = d.player.luckInitial;
      d.rolled = true;
      _appendLog(d, t('battlesim241.log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial }));
      saveState();
      _renderAll();
    });

    document.getElementById(`${stateKey}-enemy-pick`).addEventListener('input', e => {
      const d = _data();
      if (!d || isSpectralFightActive(d)) return;
      const name = e.target.value;
      if (d.encounter || d.result) {
        setupSpectralEncounter(d, { name, attack: d.enemy.skill, hp: d.enemy.staminaMax });
        _renderInputs();
      } else d.enemy.name = name;
      saveState();
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [`${stateKey}-provisions-left`]:   ['player', 'provisionsLeft'],
      [`${stateKey}-player-skill`]:      ['player', 'skill'],
      [`${stateKey}-player-skillmax`]:   ['player', 'skillInitial'],
      [`${stateKey}-player-stamina`]:    ['player', 'stamina'],
      [`${stateKey}-player-staminamax`]: ['player', 'staminaInitial'],
      [`${stateKey}-player-luck`]:       ['player', 'luck'],
      [`${stateKey}-player-luckmax`]:    ['player', 'luckInitial'],
      [`${stateKey}-enemy-skill`]:       ['enemy', 'skill'],
      [`${stateKey}-enemy-stamina`]:        ['enemy', 'stamina'],
      [`${stateKey}-enemy-staminamax`]:     ['enemy', 'staminaMax'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map || isSpectralFightActive(d) || d.encounter && map[0] === 'enemy') return;
      val = Math.max(0, val);
      if (id === `${stateKey}-player-skill`) val = Math.min(val, d.player.skillInitial);
      if (id === `${stateKey}-player-stamina`) val = Math.min(val, d.player.staminaInitial);
      if (id === `${stateKey}-player-luck`) val = Math.min(val, d.player.luckInitial);
      if (id === `${stateKey}-enemy-stamina`) val = Math.min(val, d.enemy.staminaMax);
      d[map[0]][map[1]] = val;
      if (id === `${stateKey}-player-skillmax`) d.player.skill = Math.min(d.player.skill, val);
      if (id === `${stateKey}-player-staminamax`) d.player.stamina = Math.min(d.player.stamina, val);
      if (id === `${stateKey}-player-luckmax`) d.player.luck = Math.min(d.player.luck, val);
      if (id === `${stateKey}-enemy-staminamax`) d.enemy.stamina = Math.min(d.enemy.stamina, val);
      saveState();
      _renderInputs();
    }
    overlay.querySelectorAll(`.inv-qty-input[id^="${stateKey}-"]`).forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      input.addEventListener('input', () => {
        const raw = String(input.value).replace(/[^0-9]/g, '');
        if (raw !== input.value) input.value = raw;
        _applyField(input.id, Number(raw) || 0);
      });
    });
    overlay.querySelectorAll(`.inv-qty-btn[data-id^="${stateKey}-"]`).forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const input = document.getElementById(btnEl.dataset.id);
        if (!input || !FIELD_MAP[btnEl.dataset.id]) return;
        const next = Math.max(0, (Number(input.value) || 0) + Number(btnEl.dataset.delta));
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete();
  }

  function _numField(label, id) {
    const owner = id.startsWith(`${stateKey}-enemy-`) ? 'enemy' : 'player';
    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <div class="inv-qty-wrap">
          <button class="inv-qty-btn" data-combat-setup="${owner}" data-id="${id}" data-delta="-1">−</button>
          <input id="${id}" data-combat-setup="${owner}" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric">
          <button class="inv-qty-btn" data-combat-setup="${owner}" data-id="${id}" data-delta="1">+</button>
        </div>
      </div>`;
  }

  return { init: initSim241, render: renderSim241, setVisible: setSim241Visible };
}

export const { init, render, setVisible } = createSpectralStalkersPanel();
export { init as initSim241, render as renderSim241, setVisible as setSim241Visible };
