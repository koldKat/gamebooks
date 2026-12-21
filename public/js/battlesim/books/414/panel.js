import { createState } from './state.js';
import { createCombat } from './combat.js';

import { currentPlaythrough, saveState, apiFetch, currentBookId } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

import { definition as originalDefinition } from './definition.js';

export function createMagicTrapPanel(definition = originalDefinition) {
  const stateKey = definition.stateKey;
  const t = (key, params) => translate(key.replace(/^battlesim414(?=\.)/, definition.i18nPrefix), params);

  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, SVG_SKULL, SVG_TROPHY, _appendLog, _applyEnemyDefeat, _applyPlayerFall, _battleOver, _checkField, _data, _emptyEnemy, _enemyList, _enemyName, _enemyNameSafe, _exchange, _loadEnemyList, _numField, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _resetBattle, _rollTable, _setChecked, _setVal, _setupAutocomplete, apiFetch, closeSim414, currentBookId, currentPlaythrough, escapeHtml, getPlayBtnRow, initSim414, openSim414, registerPanelShortcut, renderSim414, saveState, setSim414Visible, shortcutLabel, showAlert, t });
  const { _data, _appendLog, _battleOver, _recordOutcome } = createState(simulatorContext, definition.stateKey);
  const { _emptyEnemy, _rollTable, _enemyName, _enemyNameSafe, _applyEnemyDefeat, _applyPlayerFall, _exchange, _resetBattle } = createCombat(simulatorContext);
  // END SIMULATOR WIRING
  // Battle Simulator (Вълшебният капан, book 414)
  // New fights use the approved uniform 1-12 fallback; saved fights keep their range.

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // ── Combat ───────────────────────────────────────────────────────────────────

  // ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${definition.id}/enemies`);
      _enemyList = res.ok ? await res.json() : [];
    } catch (_) {
      _enemyList = [];
    }
    return _enemyList;
  }

  function _setupAutocomplete(inputId, dropdownId, onSelect) {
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
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('battlesim414.ui.endurance')}:${e.hp ?? '?'}</span></li>`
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

  // ── Render ───────────────────────────────────────────────────────────────────

  function _setVal(id, v) { const el = document.getElementById(id); if (el) el.value = v; }
  function _setChecked(id, v) { const el = document.getElementById(id); if (el) el.checked = !!v; }

  function _renderInputs(skipEnemyPick) {
    const d = _data();
    if (!d) return;
    const p = d.player, e = d.enemy;

    _setVal(`${stateKey}-player-skill`, p.skill);
    _setVal(`${stateKey}-player-endurance`, p.endurance);
    _setVal(`${stateKey}-player-endurancemax`, p.enduranceInitial);
    _setChecked(`${stateKey}-player-unarmed`, p.unarmed);

    if (!skipEnemyPick) _setVal(`${stateKey}-enemy-pick`, e.name);
    _setVal(`${stateKey}-enemy-skill`, e.skill);
    _setVal(`${stateKey}-enemy-endurance`, e.endurance);
    _setVal(`${stateKey}-enemy-endurancemax`, e.enduranceMax);
    _setChecked(`${stateKey}-enemy-unarmed`, e.unarmed);

    const over = _battleOver(d);
    document.getElementById(`${stateKey}-exchange`).disabled = over;

    const status = document.getElementById(`${stateKey}-status`);
    if (p.endurance <= 0) status.innerHTML = t('battlesim414.status.fallen', { skull: SVG_SKULL });
    else if (e.enduranceMax > 0 && e.endurance <= 0) status.innerHTML = t('battlesim414.status.victory', { trophy: SVG_TROPHY });
    else status.innerHTML = '';
  }

  function _renderLog() {
    const d = _data();
    const el = document.getElementById(`${stateKey}-log`);
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(`${stateKey}-history-summary`);
    const listEl = document.getElementById(`${stateKey}-history-list`);
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('battlesim414.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim414.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim414.history.won') : t('battlesim414.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${t('battlesim414.ui.endurance')} ${h.playerEndurance}/${h.playerEnduranceMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderAll() {
    _renderInputs(true);
    _renderLog();
    _renderHistory();
  }

  function renderSim414() {
    const overlay = document.getElementById(`${stateKey}-overlay`);
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { closeSim414(); return; }
    _renderAll();
  }

  function openSim414() {
    if (!_data()) {
      showAlert(t('battlesim.no_active_playthrough'));
      return;
    }
    _renderAll();
    document.getElementById(`${stateKey}-overlay`).classList.add('active');
  }

  function closeSim414() {
    document.getElementById(`${stateKey}-overlay`)?.classList.remove('active');
  }

  function setSim414Visible(visible) {
    const btn = document.getElementById(`${stateKey}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closeSim414();
  }

  // ── Init ──────────────────────────────────────────────────────────────────────

  function initSim414() {
    const overlay = document.createElement('div');
    overlay.id        = `${stateKey}-overlay`;
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim414.ui.title')}</span>
          <button id="${stateKey}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim414.ui.you')}</div>
              ${_numField(t('battlesim414.ui.skill'), `${stateKey}-player-skill`)}
              ${_numField(t('battlesim414.ui.endurance'), `${stateKey}-player-endurance`)}
              ${_numField(t('battlesim414.ui.endurance_initial'), `${stateKey}-player-endurancemax`)}
              ${_checkField(t('battlesim414.ui.unarmed'), `${stateKey}-player-unarmed`)}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim414.ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim414.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                  <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim414.ui.skill'), `${stateKey}-enemy-skill`)}
              ${_numField(t('battlesim414.ui.endurance'), `${stateKey}-enemy-endurance`)}
              ${_numField(t('battlesim414.ui.endurance_max'), `${stateKey}-enemy-endurancemax`)}
              ${_checkField(t('battlesim414.ui.unarmed'), `${stateKey}-enemy-unarmed`)}
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-exchange" class="inv-add-btn bsim-action-primary">${t('battlesim414.btn.exchange')}</button>
              <button id="${stateKey}-reset" class="inv-add-btn">${t('battlesim414.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history" open>
              <summary id="${stateKey}-history-summary">${t('battlesim414.history.summary', { n: 0 })}</summary>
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

    btn.addEventListener('click', openSim414);
    document.getElementById(`${stateKey}-close`).addEventListener('click', closeSim414);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim414(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${stateKey}-overlay`),
      open:  openSim414,
      close: closeSim414,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim414();
    });

    document.getElementById(`${stateKey}-exchange`).addEventListener('click', _exchange);
    document.getElementById(`${stateKey}-reset`).addEventListener('click', _resetBattle);

    document.getElementById(`${stateKey}-enemy-pick`).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemy.name = e.target.value;
      saveState();
    });
    _setupAutocomplete(`${stateKey}-enemy-pick`, `${stateKey}-enemy-pick-dropdown`, enemy => {
      const d = _data();
      if (!d) return;
      d.enemy.name        = enemy.name;
      d.enemy.skill        = enemy.attack ?? 0;
      d.enemy.endurance    = enemy.hp ?? 0;
      d.enemy.enduranceMax = enemy.hp ?? 0;
      d.enemy.unarmed      = false;
      d.printedCombatRules = 1;
      d.chanceRollRange = 12;
      saveState();
      _renderAll();
    });

    const fieldMap = {
      [`${stateKey}-player-skill`]: ['player', 'skill'], [`${stateKey}-player-endurance`]: ['player', 'endurance'],
      [`${stateKey}-player-endurancemax`]: ['player', 'enduranceInitial'],
      [`${stateKey}-enemy-skill`]: ['enemy', 'skill'], [`${stateKey}-enemy-endurance`]: ['enemy', 'endurance'],
      [`${stateKey}-enemy-endurancemax`]: ['enemy', 'enduranceMax'],
    };
    for (const [id, path] of Object.entries(fieldMap)) {
      const input = document.getElementById(id);
      input.addEventListener('change', () => {
        const d = _data();
        if (!d) return;
        const val = parseInt(input.value, 10) || 0;
        d[path[0]][path[1]] = Math.max(0, val);
        saveState();
        _renderInputs(true);
      });
    }
    const checkMap = {
      [`${stateKey}-player-unarmed`]: ['player', 'unarmed'],
      [`${stateKey}-enemy-unarmed`]: ['enemy', 'unarmed'],
    };
    for (const [id, path] of Object.entries(checkMap)) {
      const input = document.getElementById(id);
      input.addEventListener('change', () => {
        const d = _data();
        if (!d) return;
        d[path[0]][path[1]] = input.checked;
        saveState();
      });
    }
    overlay.querySelectorAll('.inv-qty-btn').forEach(btn2 => {
      btn2.addEventListener('click', () => {
        const input = document.getElementById(btn2.dataset.id);
        if (!input) return;
        const delta = parseInt(btn2.dataset.delta, 10);
        input.value = (parseInt(input.value, 10) || 0) + delta;
        input.dispatchEvent(new Event('change'));
      });
    });
  }

  function _numField(label, id) {

    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <div class="inv-qty-wrap">
          <button class="inv-qty-btn" data-id="${id}" data-delta="-1">−</button>
          <input id="${id}" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric">
          <button class="inv-qty-btn" data-id="${id}" data-delta="1">+</button>
        </div>
      </div>`;
  }

  function _checkField(label, id) {

    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <input id="${id}" type="checkbox">
      </div>`;
  }
  return { init: initSim414, render: renderSim414, setVisible: setSim414Visible };
}
const originalPanel = createMagicTrapPanel();
export const { init: initSim414, render: renderSim414, setVisible: setSim414Visible } = originalPanel;
export { initSim414 as init, renderSim414 as render, setSim414Visible as setVisible };
