import { WOUND_DMG } from '../../books/130/definition.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';


// Battle Simulator (Тайната на светещия мъх / Secret of the Glowing Moss, book 130)
// Compare random pick + STRENGTH; higher deals 2 LIFE, ties miss.
// Starting STRENGTH = max(0,pick-6)+10; LIFE = pick+30.

import { currentPlaythrough, saveState, apiFetch, currentBookId } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

 // Draw from the printed 60-cell chance table.

export function createGlowingMossPanel(definition) {
const id = suffix => `${definition.stateKey}-${suffix}`;
const t = (key, values) => translate(key.startsWith('battlesim130.') ? definition.i18nPrefix + key.slice('battlesim130'.length) : key, values);
let chanceTable = null;
// BEGIN SIMULATOR WIRING
const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, SVG_SKULL, SVG_TROPHY, WOUND_DMG, chanceTable, stateKey: definition.stateKey, _appendLog, _checkBattleEnd, _data, _enemyList, _enemyName, _enemyNameSafe, _loadEnemyList, _numField, _pick, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _resetBattle, _runRound, _setVal, _setupAutocomplete, apiFetch, closeSim130, currentBookId, currentPlaythrough, escapeHtml, getPlayBtnRow, initSim130, openSim130, registerPanelShortcut, renderSim130, saveState, setSim130Visible, shortcutLabel, showAlert, t });
const { _data, _appendLog, _recordOutcome } = createState(simulatorContext);
const { _pick, _enemyName, _enemyNameSafe, _runRound, _checkBattleEnd, _resetBattle } = createCombat(simulatorContext);
// END SIMULATOR WIRING
// ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

let _enemyList = null;
async function _loadEnemyList() {
  if (_enemyList) return _enemyList;
  try {
    const res = await apiFetch(`/api/books/${definition.id}/enemies`);
    if (!res.ok) throw new Error('Could not load opponents');
    const rows = await res.json();
    chanceTable = rows.find(row => Array.isArray(row.stats?.chanceTable))?.stats.chanceTable;
    if (!Array.isArray(chanceTable) || chanceTable.length !== 60 || chanceTable.some(value => !Number.isInteger(value) || value < 2 || value > 12)) throw new Error('Invalid chance table');
    _enemyList = rows.filter(row => row.attack != null && row.hp != null);
  } catch (error) {
    _enemyList = null;
    throw error;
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
      `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${e.attack ?? '?'}/${e.hp ?? '?'}</span></li>`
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
  _setVal(id('strength'), d.strength);
  _setVal(id('strengthmax'), d.strengthInitial);
  _setVal(id('life'), d.life);
  _setVal(id('lifemax'), d.lifeInitial);
  _setVal(id('enemy-strength'), d.enemy.strength);
  _setVal(id('enemy-life'), d.enemy.life);
  _setVal(id('enemy-lifemax'), d.enemy.lifeMax);
  if (!skipEnemyPick) _setVal(id('enemy-pick'), d.enemy.name);

  const status = document.getElementById(id('status'));
  if (!d.rolled) {
    status.textContent = t('battlesim130.status.not_ready');
  } else if (d.life <= 0) {
    status.textContent = t('battlesim130.status.fallen');
  } else if (d.enemy.life <= 0 && d.enemy.lifeMax > 0) {
    status.textContent = t('battlesim130.status.defeated', { enemy: _enemyName(d) });
  } else {
    status.textContent = '';
  }
  document.getElementById(id('round')).disabled = !d.rolled || d.life <= 0 || d.enemy.life <= 0;
}

function _renderLog() {
  const d = _data();
  const el = document.getElementById(id('log'));
  if (!el || !d) return;
  el.innerHTML = d.log.slice().reverse().join('<br>');
}

function _renderHistory() {
  const d      = _data();
  const sumEl  = document.getElementById(id('history-summary'));
  const listEl = document.getElementById(id('history-list'));
  if (!d || !sumEl || !listEl) return;
  sumEl.textContent = t('battlesim130.history.summary', { n: d.history.length });
  if (!d.history.length) {
    listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim130.history.empty')}</div>`;
    return;
  }
  listEl.innerHTML = d.history.slice().reverse().map(h => {
    const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
    const result = h.outcome === 'win' ? t('battlesim130.history.won') : t('battlesim130.history.lost');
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

function renderSim130() {
  const overlay = document.getElementById(id('overlay'));
  if (!overlay || !overlay.classList.contains('active')) return;
  if (!_data()) { closeSim130(); return; }
  _renderAll();
}

function openSim130() {
  if (!_data()) {
    showAlert(t('battlesim.no_active_playthrough'));
    return;
  }
  _renderAll();
  document.getElementById(id('overlay')).classList.add('active');
}

function closeSim130() {
  document.getElementById(id('overlay'))?.classList.remove('active');
}

function setSim130Visible(visible) {
  const btn = document.getElementById(id('btn'));
  if (btn) btn.style.display = visible ? '' : 'none';
  if (!visible) closeSim130();
}

// ── Init ──────────────────────────────────────────────────────────────────────

function initSim130() {
  const overlay = document.createElement('div');
  overlay.id        = id('overlay');
  overlay.className = 'inv-overlay';
  overlay.innerHTML = `
    <div class="inv-modal bsim-modal">
      <div class="inv-modal-hdr">
        <span class="inv-modal-title">${t('battlesim130.ui.title')}</span>
        <button id="${id('close')}" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
      </div>
      <div class="bsim-body">
        <div class="bsim-col bsim-col-left">
          <div class="bsim-side">
            <div class="inv-edit-row bsim-life-roll-row">
              <button id="${id('roll')}" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim130.btn.roll')}</button>
            </div>
            ${_numField(t('battlesim130.ui.strength'), id('strength'))}
            ${_numField(t('battlesim130.ui.strength_initial'), id('strengthmax'))}
            ${_numField(t('battlesim130.ui.life'), id('life'))}
            ${_numField(t('battlesim130.ui.life_initial'), id('lifemax'))}
          </div>
          <div class="bsim-side">
            <div class="inv-edit-row">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim130.ui.pick')}</span>
              <div class="autocomplete-wrap bsim-enemy-ac">
                <input id="${id('enemy-pick')}" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${id('enemy-pick-dropdown')}">
                <ul id="${id('enemy-pick-dropdown')}" class="autocomplete-dropdown" role="listbox"></ul>
              </div>
            </div>
            ${_numField(t('battlesim130.ui.enemy_strength'), id('enemy-strength'))}
            ${_numField(t('battlesim130.ui.enemy_life'), id('enemy-life'))}
            ${_numField(t('battlesim130.ui.enemy_life_max'), id('enemy-lifemax'))}
          </div>
          <div id="${id('status')}" class="bsim-status"></div>
          <div class="inv-modal-ftr">
            <button id="${id('round')}" class="inv-add-btn bsim-action-primary">${t('battlesim130.btn.round')}</button>
            <button id="${id('reset')}" class="inv-add-btn">${t('battlesim130.btn.reset')}</button>
          </div>
        </div>
        <div class="bsim-col bsim-col-right">
          <details class="bsim-history">
            <summary id="${id('history-summary')}">${t('battlesim130.history.summary', { n: 0 })}</summary>
            <div id="${id('history-list')}" class="bsim-history-list"></div>
          </details>
          <div id="${id('log')}" class="bsim-log"></div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const btn = document.createElement('button');
  btn.id            = id('btn');
  btn.innerHTML     = shortcutLabel(t('battlesim.title'));
  btn.style.display = 'none';
  getPlayBtnRow().appendChild(btn);

  btn.addEventListener('click', openSim130);
  document.getElementById(id('close')).addEventListener('click', closeSim130);
  let _mdOnOverlay = false;
  overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
  overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim130(); });
  registerPanelShortcut('KeyS', {
    getButton:  () => btn,
    getOverlay: () => overlay,
    otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(overlayId => overlayId !== id('overlay')),
    open:  openSim130,
    close: closeSim130,
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim130();
  });

  document.getElementById(id('round')).addEventListener('click', _runRound);
  document.getElementById(id('reset')).addEventListener('click', _resetBattle);

  document.getElementById(id('roll')).addEventListener('click', () => {
    const d = _data();
    if (!d || d.rolled) return;
    d.strengthInitial = Math.max(0, _pick() - 6) + 10;
    d.lifeInitial      = _pick() + 30;
    d.strength = d.strengthInitial;
    d.life     = d.lifeInitial;
    d.rolled   = true;
    _appendLog(d, t('battlesim130.log.rolled'));
    saveState();
    _renderAll();
  });

  document.getElementById(id('enemy-pick')).addEventListener('input', e => {
    const d = _data();
    if (!d) return;
    d.enemy.name = e.target.value;
    saveState();
  });
  _setupAutocomplete(id('enemy-pick'), id('enemy-pick-dropdown'), enemy => {
    const d = _data();
    if (!d) return;
    d.enemy.name          = enemy.name;
    d.enemy.strength       = enemy.attack ?? 0;
    d.enemy.life           = enemy.hp ?? 0;
    d.enemy.lifeMax        = enemy.hp ?? 0;
    d.roundsThisBattle     = 0;
    saveState();
    _renderInputs(true);
  });

  const fieldMap = {
    [id('strength')]: ['strength'], [id('strengthmax')]: ['strengthInitial'],
    [id('life')]: ['life'], [id('lifemax')]: ['lifeInitial'],
    [id('enemy-strength')]: ['enemy', 'strength'], [id('enemy-life')]: ['enemy', 'life'], [id('enemy-lifemax')]: ['enemy', 'lifeMax'],
  };
  for (const [fieldId, path] of Object.entries(fieldMap)) {
    const input = document.getElementById(fieldId);
    input.addEventListener('change', () => {
      const d = _data();
      if (!d) return;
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
      if (!input) return;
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

return { init: initSim130, render: renderSim130, setVisible: setSim130Visible, loadData: _loadEnemyList };
}
