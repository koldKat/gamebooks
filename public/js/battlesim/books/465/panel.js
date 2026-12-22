import { definition as originalDefinition } from "./definition.js";
import { createState } from './state.js';
import { createCombat } from './combat.js';


// Battle Simulator (Свръхразум / "Superintellect", book 465)
// Opposed 2d6 without skill: higher roll lands one hit, ties miss.
// The player's 50-hit defensive field carries damage between fights.

import { currentPlaythrough, saveState, apiFetch, currentBookId } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

export function createSuperintellectPanel(definition = originalDefinition) {
  const ID = definition.stateKey;
  const t = (key, params) => translate(key.replace(/^battlesim465\./, `${definition.i18nPrefix}.`), params);
// BEGIN SIMULATOR WIRING
const simulatorContext = () => ({ ID, ALL_PANEL_OVERLAY_IDS, SVG_SKULL, SVG_TROPHY, _appendLog, _data, _enemyDefeated, _enemyList, _enemyName, _enemyNameSafe, _hasEnemy, _loadEnemyList, _numField, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _renderStatus, _resetBattle, _roll2d6, _runRound, _setupEnemyAutocomplete, apiFetch, closeSim465, currentBookId, currentPlaythrough, escapeHtml, getPlayBtnRow, initSim465, openSim465, registerPanelShortcut, renderSim465, saveState, setSim465Visible, shortcutLabel, showAlert, t });
const { _data, _appendLog, _recordOutcome } = createState(simulatorContext);
const { _roll2d6, _enemyName, _enemyNameSafe, _enemyDefeated, _hasEnemy, _runRound, _resetBattle } = createCombat(simulatorContext);
// END SIMULATOR WIRING


const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

// ── Combat ───────────────────────────────────────────────────────────────────

// ── Render ────────────────────────────────────────────────────────────────

function _renderStatus() {
  const d  = _data();
  const el = document.getElementById(`${ID}-status`);
  if (!d || !el) return;
  const hasEnemy = _hasEnemy(d);
  const locked = d.roundsThisBattle > 0 && hasEnemy && d.player.field > 0 && !_enemyDefeated(d);
  for (const control of document.getElementById(`${ID}-overlay`).querySelectorAll('.inv-qty-input, .inv-qty-btn, .bsim-enemy-ac input')) {
    control.disabled = locked;
  }
  if (d.player.field <= 0)                el.innerHTML = t('battlesim465.status.fallen', { skull: SVG_SKULL });
  else if (hasEnemy && _enemyDefeated(d)) el.innerHTML = t('battlesim465.status.victory', { trophy: SVG_TROPHY });
  else                                    el.innerHTML = '';
  const over = !hasEnemy || d.player.field <= 0 || _enemyDefeated(d);
  document.getElementById(`${ID}-round`).disabled = over;
}

function _renderHistory() {
  const d      = _data();
  const sumEl  = document.getElementById(`${ID}-history-summary`);
  const listEl = document.getElementById(`${ID}-history-list`);
  if (!d || !sumEl || !listEl) return;
  sumEl.textContent = t('battlesim465.history.summary', { n: d.history.length });
  if (!d.history.length) {
    listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim465.history.empty')}</div>`;
    return;
  }
  listEl.innerHTML = d.history.slice().reverse().map(h => {
    const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
    const result = h.outcome === 'win' ? t('battlesim465.history.won') : t('battlesim465.history.lost');
    const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    return `<div class="bsim-history-row">
      <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
      <span class="bsim-history-meta">${t('battlesim465.ui.field')} ${h.playerField}/${h.playerFieldMax} · ${date}</span>
    </div>`;
  }).join('');
}

function _renderLog() {
  const d  = _data();
  const el = document.getElementById(`${ID}-log`);
  if (!el || !d) return;
  el.innerHTML = d.log.slice().reverse().join('<br>');
}

function _renderInputs() {
  const d = _data();
  if (!d) return;

  document.getElementById(`${ID}-player-field`).value    = Math.min(d.player.field, d.player.fieldInitial);
  document.getElementById(`${ID}-player-fieldmax`).value = d.player.fieldInitial;
  document.getElementById(`${ID}-player-wounddmg`).value = d.player.woundDamage;

  document.getElementById(`${ID}-enemy-pick`).value       = d.enemy.name;
  document.getElementById(`${ID}-enemy-stamina`).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
  document.getElementById(`${ID}-enemy-staminamax`).value = d.enemy.staminaMax;
  document.getElementById(`${ID}-enemy-wounddmg`).value   = d.enemy.woundDamage;

  _renderStatus();
}

function _renderAll() {
  _renderInputs();
  _renderLog();
  _renderHistory();
}

function renderSim465() {
  const overlay = document.getElementById(`${ID}-overlay`);
  if (!overlay || !overlay.classList.contains('active')) return;
  if (!_data()) { closeSim465(); return; }
  _renderAll();
}

function openSim465() {
  if (!_data()) {
    showAlert(t('battlesim.no_active_playthrough'));
    return;
  }
  _renderAll();
  document.getElementById(`${ID}-overlay`).classList.add('active');
}

function closeSim465() {
  document.getElementById(`${ID}-overlay`)?.classList.remove('active');
}

function setSim465Visible(visible) {
  const btn = document.getElementById(`${ID}-btn`);
  if (btn) btn.style.display = visible ? '' : 'none';
  if (!visible) closeSim465();
}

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
      `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('battlesim465.ui.hits_abbrev')}:${e.hp ?? '?'}</span></li>`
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

function initSim465() {
  const overlay = document.createElement('div');
  overlay.id        = `${ID}-overlay`;
  overlay.className = 'inv-overlay';
  overlay.innerHTML = `
    <div class="inv-modal bsim-modal">
      <div class="inv-modal-hdr">
        <span class="inv-modal-title">${t('battlesim465.title')}</span>
        <button id="${ID}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
      </div>
      <div class="bsim-body">
        <div class="bsim-col bsim-col-left">
          <div class="bsim-side">
            <div class="bsim-side-title">${t('battlesim465.ui.you')}</div>
            ${_numField(t('battlesim465.ui.field'), `${ID}-player-field`)}
            ${_numField(t('battlesim465.ui.field_initial'), `${ID}-player-fieldmax`)}
            ${_numField(t('battlesim465.ui.player_wound_dmg'), `${ID}-player-wounddmg`)}
          </div>
          <div class="bsim-side">
            <div class="bsim-side-title">${t('battlesim465.ui.enemy')}</div>
            <div class="inv-edit-row">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim465.ui.pick')}</span>
              <div class="autocomplete-wrap bsim-enemy-ac">
                <input id="${ID}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${ID}-enemy-pick-dropdown">
                <ul id="${ID}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
              </div>
            </div>
            ${_numField(t('battlesim465.ui.stamina'), `${ID}-enemy-stamina`)}
            ${_numField(t('battlesim465.ui.stamina_max'), `${ID}-enemy-staminamax`)}
            ${_numField(t('battlesim465.ui.wound_dmg'), `${ID}-enemy-wounddmg`)}
          </div>
          <div id="${ID}-status" class="bsim-status"></div>
          <div class="inv-modal-ftr">
            <button id="${ID}-round" class="inv-add-btn bsim-action-primary">${t('battlesim465.btn.round')}</button>
            <button id="${ID}-reset" class="inv-add-btn">${t('battlesim465.btn.reset')}</button>
          </div>
        </div>
        <div class="bsim-col bsim-col-right">
          <details class="bsim-history" open>
            <summary id="${ID}-history-summary">${t('battlesim465.history.summary', { n: 0 })}</summary>
            <div id="${ID}-history-list" class="bsim-history-list"></div>
          </details>
          <div id="${ID}-log" class="bsim-log"></div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const btn = document.createElement('button');
  btn.id            = `${ID}-btn`;
  btn.innerHTML     = shortcutLabel(t('battlesim.title'));
  btn.style.display = 'none';
  getPlayBtnRow().appendChild(btn);

  btn.addEventListener('click', openSim465);
  document.getElementById(`${ID}-close`).addEventListener('click', closeSim465);
  let _mdOnOverlay = false;
  overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
  overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim465(); });
  registerPanelShortcut('KeyS', {
    getButton:  () => btn,
    getOverlay: () => overlay,
    otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${ID}-overlay`),
    open:  openSim465,
    close: closeSim465,
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim465();
  });

  document.getElementById(`${ID}-round`).addEventListener('click', _runRound);
  document.getElementById(`${ID}-reset`).addEventListener('click', _resetBattle);

  document.getElementById(`${ID}-enemy-pick`).addEventListener('input', e => {
    const d = _data();
    if (!d) return;
    if (d.player.field <= 0 || _enemyDefeated(d)) d.roundsThisBattle = 0;
    d.enemy.name = e.target.value;
    saveState();
  });

  // Plain numeric steppers
  const FIELD_MAP = {
    [`${ID}-player-field`]:      ['player', 'field'],
    [`${ID}-player-fieldmax`]:   ['player', 'fieldInitial'],
    [`${ID}-player-wounddmg`]:   ['player', 'woundDamage'],
    [`${ID}-enemy-stamina`]:     ['enemy', 'stamina'],
    [`${ID}-enemy-staminamax`]:  ['enemy', 'staminaMax'],
    [`${ID}-enemy-wounddmg`]:    ['enemy', 'woundDamage'],
  };
  function _applyField(id, val) {
    const d = _data();
    if (!d) return;
    const map = FIELD_MAP[id];
    if (!map) return;
    if (d.player.field <= 0 || _enemyDefeated(d)) d.roundsThisBattle = 0;
    val = Math.max(0, val);
    if (id === `${ID}-player-field`) val = Math.min(val, d.player.fieldInitial);
    if (id === `${ID}-enemy-stamina`) val = Math.min(val, d.enemy.staminaMax);
    d[map[0]][map[1]] = val;
    if (id === `${ID}-player-fieldmax`) d.player.field = Math.min(d.player.field, val);
    if (id === `${ID}-enemy-staminamax`) d.enemy.stamina = Math.min(d.enemy.stamina, val);
    saveState();
    _renderInputs();
  }
  overlay.querySelectorAll(`.inv-qty-input[id^="${ID}-"]`).forEach(input => {
    if (!FIELD_MAP[input.id]) return;
    input.addEventListener('input', () => {
      const raw = String(input.value).replace(/[^0-9]/g, '');
      if (raw !== input.value) input.value = raw;
      _applyField(input.id, Number(raw) || 0);
    });
  });
  overlay.querySelectorAll(`.inv-qty-btn[data-id^="${ID}-"]`).forEach(btnEl => {
    btnEl.addEventListener('click', () => {
      const input = document.getElementById(btnEl.dataset.id);
      if (!input || !FIELD_MAP[btnEl.dataset.id]) return;
      const next = Math.max(0, Number(input.value) || 0) + Number(btnEl.dataset.delta);
      _applyField(btnEl.dataset.id, next);
    });
  });

  _setupEnemyAutocomplete(`${ID}-enemy-pick`, `${ID}-enemy-pick-dropdown`, enemy => {
    const d = _data();
    if (!d) return;
    d.enemy.name = enemy.name;
    if (enemy.hp != null) { d.enemy.stamina = enemy.hp; d.enemy.staminaMax = enemy.hp; }
    d.roundsThisBattle = 0;
    saveState();
    _renderAll();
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

  return { init: initSim465, render: renderSim465, setVisible: setSim465Visible };
}

export const { init, render, setVisible } = createSuperintellectPanel();
export { init as initSim465, render as renderSim465, setVisible as setSim465Visible };
