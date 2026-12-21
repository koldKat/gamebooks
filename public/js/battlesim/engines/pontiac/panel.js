const WOUND_DMG = 2;
import { createState } from './state.js';
import { createCombat } from './combat.js';


// Battle Simulator (Войната на Понтиак / War of Pontiac, book 83)
// Single-combat appendix: each side attacks using two random picks; wounds cost 2 ENDURANCE.
// Appendix B/C uses the same player STRENGTH + weapon total on either turn; ties favor the player.

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";


const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

export function createPontiacPanel({ id, stateKey, i18nPrefix }) {
  const t = (key, params) => translate(key.startsWith("battlesim83.") ? i18nPrefix + key.slice("battlesim83".length) : key, params);
// BEGIN SIMULATOR WIRING
const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, SVG_SKULL, SVG_TROPHY, WOUND_DMG, _appendLog, _checkBattleEnd, _data, _enemyList, _enemyName, _enemyNameSafe, _enemyStrike, _loadEnemyList, _numField, _pick, _playerStrike, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _resetBattle, _runRound, _setVal, _setupAutocomplete, apiFetch, closeSim83, currentPlaythrough, escapeHtml, getPlayBtnRow, initSim83, openSim83, registerPanelShortcut, renderSim83, saveState, setSim83Visible, shortcutLabel, showAlert, t });
const { _data, _appendLog, _recordOutcome } = createState(simulatorContext, stateKey);
const { _pick, _enemyName, _enemyNameSafe, _playerStrike, _enemyStrike, _checkBattleEnd, _runRound, _resetBattle } = createCombat(simulatorContext);
// END SIMULATOR WIRING
 // Appendix B/C uses two six-sided dice.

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
      `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${e.attack ?? '?'}/${e.defense ?? '?'}/${e.hp ?? '?'}</span></li>`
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

function _renderInputs(skipEnemyPick) {
  const d = _data();
  if (!d) return;
  _setVal(`${stateKey}-strength`, d.strength);
  _setVal(`${stateKey}-strengthmax`, d.strengthInitial);
  _setVal(`${stateKey}-weapon`, d.weapon);
  _setVal(`${stateKey}-endurance`, d.endurance);
  _setVal(`${stateKey}-endurancemax`, d.enduranceInitial);
  _setVal(`${stateKey}-enemy-attack`, d.enemy.attack);
  _setVal(`${stateKey}-enemy-defense`, d.enemy.defense);
  _setVal(`${stateKey}-enemy-endurance`, d.enemy.endurance);
  _setVal(`${stateKey}-enemy-endurancemax`, d.enemy.enduranceMax);
  if (!skipEnemyPick) _setVal(`${stateKey}-enemy-pick`, d.enemy.name);

  const locked = d.roundsThisBattle > 0 && d.endurance > 0 && d.enemy.endurance > 0;
  const overlay = document.getElementById(`${stateKey}-overlay`);
  for (const input of overlay.querySelectorAll('input')) input.disabled = locked;
  for (const button of overlay.querySelectorAll('.inv-qty-btn')) button.disabled = locked;
  if (locked) document.getElementById(`${stateKey}-enemy-pick-dropdown`).classList.remove('open');
  const status = document.getElementById(`${stateKey}-status`);
  if (d.endurance <= 0) {
    status.textContent = t('battlesim83.status.fallen');
  } else if (d.enemy.endurance <= 0 && d.enemy.enduranceMax > 0) {
    status.textContent = t('battlesim83.status.defeated', { enemy: _enemyName(d) });
  } else {
    status.textContent = '';
  }
  document.getElementById(`${stateKey}-round`).disabled = d.endurance <= 0 || d.enemy.endurance <= 0;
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
  sumEl.textContent = t('battlesim83.history.summary', { n: d.history.length });
  if (!d.history.length) {
    listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim83.history.empty')}</div>`;
    return;
  }
  listEl.innerHTML = d.history.slice().reverse().map(h => {
    const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
    const result = h.outcome === 'win' ? t('battlesim83.history.won') : t('battlesim83.history.lost');
    const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    return `<div class="bsim-history-row">
      <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
      <span class="bsim-history-meta">${date}</span>
    </div>`;
  }).join('');
}

function _renderAll() {
  _renderInputs(true);
  _renderLog();
  _renderHistory();
}

function renderSim83() {
  const overlay = document.getElementById(`${stateKey}-overlay`);
  if (!overlay || !overlay.classList.contains('active')) return;
  if (!_data()) { closeSim83(); return; }
  _renderAll();
}

function openSim83() {
  if (!_data()) {
    showAlert(t('battlesim.no_active_playthrough'));
    return;
  }
  _renderAll();
  document.getElementById(`${stateKey}-overlay`).classList.add('active');
}

function closeSim83() {
  document.getElementById(`${stateKey}-overlay`)?.classList.remove('active');
}

function setSim83Visible(visible) {
  const btn = document.getElementById(`${stateKey}-btn`);
  if (btn) btn.style.display = visible ? '' : 'none';
  if (!visible) closeSim83();
}

// ── Init ──────────────────────────────────────────────────────────────────────

function initSim83() {
  const overlay = document.createElement('div');
  overlay.id        = `${stateKey}-overlay`;
  overlay.className = 'inv-overlay';
  overlay.innerHTML = `
    <div class="inv-modal bsim-modal">
      <div class="inv-modal-hdr">
        <span class="inv-modal-title">${t('battlesim83.ui.title')}</span>
        <button id="${stateKey}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
      </div>
      <div class="bsim-body">
        <div class="bsim-col bsim-col-left">
          <div class="bsim-side">
            ${_numField(t('battlesim83.ui.strength'), `${stateKey}-strength`)}
            ${_numField(t('battlesim83.ui.strength_initial'), `${stateKey}-strengthmax`)}
            ${_numField(t('battlesim83.ui.weapon'), `${stateKey}-weapon`)}
            ${_numField(t('battlesim83.ui.endurance'), `${stateKey}-endurance`)}
            ${_numField(t('battlesim83.ui.endurance_initial'), `${stateKey}-endurancemax`)}
          </div>
          <div class="bsim-side">
            <div class="inv-edit-row">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim83.ui.pick')}</span>
              <div class="autocomplete-wrap bsim-enemy-ac">
                <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
              </div>
            </div>
            ${_numField(t('battlesim83.ui.enemy_attack'), `${stateKey}-enemy-attack`)}
            ${_numField(t('battlesim83.ui.enemy_defense'), `${stateKey}-enemy-defense`)}
            ${_numField(t('battlesim83.ui.enemy_endurance'), `${stateKey}-enemy-endurance`)}
            ${_numField(t('battlesim83.ui.enemy_endurance_max'), `${stateKey}-enemy-endurancemax`)}
          </div>
          <div id="${stateKey}-status" class="bsim-status"></div>
          <div class="inv-modal-ftr">
            <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${t('battlesim83.btn.round')}</button>
            <button id="${stateKey}-reset" class="inv-add-btn">${t('battlesim83.btn.reset')}</button>
          </div>
        </div>
        <div class="bsim-col bsim-col-right">
          <details class="bsim-history">
            <summary id="${stateKey}-history-summary">${t('battlesim83.history.summary', { n: 0 })}</summary>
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

  btn.addEventListener('click', openSim83);
  document.getElementById(`${stateKey}-close`).addEventListener('click', closeSim83);
  let _mdOnOverlay = false;
  overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
  overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim83(); });
  registerPanelShortcut('KeyS', {
    getButton:  () => btn,
    getOverlay: () => overlay,
    otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${stateKey}-overlay`),
    open:  openSim83,
    close: closeSim83,
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim83();
  });

  document.getElementById(`${stateKey}-round`).addEventListener('click', _runRound);
  document.getElementById(`${stateKey}-reset`).addEventListener('click', _resetBattle);

  document.getElementById(`${stateKey}-enemy-pick`).addEventListener('input', e => {
    const d = _data();
    if (!d || e.target.disabled) return;
    d.enemy.name = e.target.value;
    saveState();
  });
  _setupAutocomplete(`${stateKey}-enemy-pick`, `${stateKey}-enemy-pick-dropdown`, enemy => {
    const d = _data();
    if (!d || document.getElementById(`${stateKey}-enemy-pick`).disabled) return;
    d.enemy.name          = enemy.name;
    d.enemy.attack         = enemy.attack ?? 0;
    d.enemy.defense        = enemy.defense ?? 0;
    d.enemy.endurance      = enemy.hp ?? 0;
    d.enemy.enduranceMax   = enemy.hp ?? 0;
    d.roundsThisBattle     = 0;
    saveState();
    _renderInputs(true);
  });

  const fieldMap = {
    [`${stateKey}-strength`]: ['strength'], [`${stateKey}-strengthmax`]: ['strengthInitial'],
    [`${stateKey}-weapon`]: ['weapon'],
    [`${stateKey}-endurance`]: ['endurance'], [`${stateKey}-endurancemax`]: ['enduranceInitial'],
    [`${stateKey}-enemy-attack`]: ['enemy', 'attack'], [`${stateKey}-enemy-defense`]: ['enemy', 'defense'],
    [`${stateKey}-enemy-endurance`]: ['enemy', 'endurance'], [`${stateKey}-enemy-endurancemax`]: ['enemy', 'enduranceMax'],
  };
  for (const [id, path] of Object.entries(fieldMap)) {
    const input = document.getElementById(id);
    input.addEventListener('change', () => {
      const d = _data();
      if (!d || input.disabled) return;
      const val = parseInt(input.value, 10) || 0;
      if (path.length === 1) d[path[0]] = val;
      else d[path[0]][path[1]] = val;
      saveState();
      _renderInputs(true);
    });
  }
  overlay.querySelectorAll('.inv-qty-btn').forEach(btn2 => {
    btn2.addEventListener('click', () => {
      const input = document.getElementById(btn2.dataset.id);
      if (!input || input.disabled) return;
      const delta = parseInt(btn2.dataset.delta, 10);
      input.value = (parseInt(input.value, 10) || 0) + delta;
      input.dispatchEvent(new Event('change'));
    });
  });
}

function _numField(label, id, width) {

  return `
    <div class="inv-edit-row">
      <span class="inv-edit-label bsim-stat-label">${label}</span>
      <div class="inv-qty-wrap">
        <button class="inv-qty-btn" data-id="${id}" data-delta="-1">−</button>
        <input id="${id}" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric"${width ? ` style="width:${width}"` : ''}>
        <button class="inv-qty-btn" data-id="${id}" data-delta="1">+</button>
      </div>
    </div>`;
}


  return { init: initSim83, render: renderSim83, setVisible: setSim83Visible };
}
