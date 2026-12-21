const WOUND_DMG = 2;
import { createState } from './state.js';
import { createCombat } from './combat.js';

// Battle Simulator (Огнена пустиня / Fiery Desert, book 114)
// Compare random pick + STRENGTH; higher deals 2 LIFE, ties miss.
// LIFE starts at pick+20; fast boots let the player keep the higher of two picks.

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

 // random-number table, 1-12

export function createDesertOfFirePanel({ id, stateKey, i18nPrefix }) {
const t = (key, params) => translate(key.startsWith('battlesim114.') ? i18nPrefix + key.slice('battlesim114'.length) : key, params);
// BEGIN SIMULATOR WIRING
const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, SVG_SKULL, SVG_TROPHY, WOUND_DMG, _appendLog, _checkBattleEnd, _data, _enemyList, _enemyName, _enemyNameSafe, _loadEnemyList, _numField, _pick, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _resetBattle, _runRound, _setChecked, _setVal, _setupAutocomplete, apiFetch, closeSim114, currentPlaythrough, escapeHtml, getPlayBtnRow, initSim114, openSim114, registerPanelShortcut, renderSim114, saveState, setSim114Visible, shortcutLabel, showAlert, t });
const { _data, _appendLog, _recordOutcome } = createState(simulatorContext, stateKey);
const { _pick, _enemyName, _enemyNameSafe, _runRound, _checkBattleEnd, _resetBattle } = createCombat(simulatorContext);
// END SIMULATOR WIRING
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
function _setChecked(id, v) { const el = document.getElementById(id); if (el) el.checked = v; }

function _renderInputs(skipEnemyPick) {
  const d = _data();
  if (!d) return;
  _setVal(`${stateKey}-strength`, d.strength);
  _setVal(`${stateKey}-strengthmax`, d.strengthInitial);
  _setVal(`${stateKey}-life`, d.life);
  _setVal(`${stateKey}-lifemax`, d.lifeInitial);
  _setChecked(`${stateKey}-fast-boots`, d.fastBoots);
  for (const modifier of ['gauntlet', 'gold-mail', 'elixir', 'unarmed', 'first-hit']) {
    _setChecked(`${stateKey}-${modifier}`, d.modifiers?.[modifier]);
  }
  _setVal(`${stateKey}-enemy-strength`, d.enemy.strength);
  _setVal(`${stateKey}-enemy-life`, d.enemy.life);
  _setVal(`${stateKey}-enemy-lifemax`, d.enemy.lifeMax);
  const groupMount = document.getElementById(`${stateKey}-group-target`);
  if (groupMount) {
    groupMount.hidden = !d.group;
    groupMount.innerHTML = d.group ? d.group.members.map((member, index) =>
      `<div class="inv-edit-row"><button type="button" class="inv-edit-done" data-target="${index}" aria-pressed="${d.group.target === index}" ${member.life <= 0 || d.combatOutcome ? 'disabled' : ''}>${escapeHtml(member.name)} (${member.life}/${member.lifeMax})</button></div>`).join('') : '';
  }
  for (const field of ['enemy-strength', 'enemy-life', 'enemy-lifemax']) {
    const input = document.getElementById(`${stateKey}-${field}`);
    if (input) input.disabled = Boolean(d.group);
  }
  if (!skipEnemyPick) _setVal(`${stateKey}-enemy-pick`, d.enemy.name);

  const status = document.getElementById(`${stateKey}-status`);
  if (!d.rolled) {
    status.textContent = t('battlesim114.status.not_ready');
  } else if (d.life <= 0 || d.combatOutcome === 'loss') {
    status.textContent = t(d.life > 0 ? 'battlesim114.status.encounter_lost' : 'battlesim114.status.fallen');
  } else if ((d.enemy.life <= 0 && d.enemy.lifeMax > 0) || d.combatOutcome === 'win') {
    status.textContent = t('battlesim114.status.defeated', { enemy: _enemyName(d) });
  } else {
    status.textContent = '';
  }
  document.getElementById(`${stateKey}-round`).disabled = !d.rolled || d.life <= 0 || d.enemy.life <= 0 || Boolean(d.combatOutcome);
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
  sumEl.textContent = t('battlesim114.history.summary', { n: d.history.length });
  if (!d.history.length) {
    listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim114.history.empty')}</div>`;
    return;
  }
  listEl.innerHTML = d.history.slice().reverse().map(h => {
    const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
    const result = h.outcome === 'win' ? t('battlesim114.history.won') : t('battlesim114.history.lost');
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

function renderSim114() {
  const overlay = document.getElementById(`${stateKey}-overlay`);
  if (!overlay || !overlay.classList.contains('active')) return;
  if (!_data()) { closeSim114(); return; }
  _renderAll();
}

function openSim114() {
  if (!_data()) {
    showAlert(t('battlesim.no_active_playthrough'));
    return;
  }
  _renderAll();
  document.getElementById(`${stateKey}-overlay`).classList.add('active');
}

function closeSim114() {
  document.getElementById(`${stateKey}-overlay`)?.classList.remove('active');
}

function setSim114Visible(visible) {
  const btn = document.getElementById(`${stateKey}-btn`);
  if (btn) btn.style.display = visible ? '' : 'none';
  if (!visible) closeSim114();
}

// ── Init ──────────────────────────────────────────────────────────────────────

function initSim114() {
  const overlay = document.createElement('div');
  overlay.id        = `${stateKey}-overlay`;
  overlay.className = 'inv-overlay';
  overlay.innerHTML = `
    <div class="inv-modal bsim-modal">
      <div class="inv-modal-hdr">
        <span class="inv-modal-title">${t('battlesim114.ui.title')}</span>
        <button id="${stateKey}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
      </div>
      <div class="bsim-body">
        <div class="bsim-col bsim-col-left">
          <div class="bsim-side">
            <div class="inv-edit-row bsim-life-roll-row">
              <button id="${stateKey}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim114.btn.roll')}</button>
            </div>
            ${_numField(t('battlesim114.ui.strength'), `${stateKey}-strength`)}
            ${_numField(t('battlesim114.ui.strength_initial'), `${stateKey}-strengthmax`)}
            ${_numField(t('battlesim114.ui.life'), `${stateKey}-life`)}
            ${_numField(t('battlesim114.ui.life_initial'), `${stateKey}-lifemax`)}
            <div class="inv-edit-row bsim-ae-row">
              <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-fast-boots" class="inv-edit-check"> ${t('battlesim114.ui.fast_boots_toggle')}</label>
            </div>
            ${['gauntlet', 'gold-mail', 'elixir', 'unarmed', 'first-hit'].map(modifier => `<div class="inv-edit-row bsim-ae-row"><label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-${modifier}" class="inv-edit-check"> ${t('battlesim114.ui.' + modifier)}</label></div>`).join('')}
          </div>
          <div class="bsim-side">
            <div class="inv-edit-row">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim114.ui.pick')}</span>
              <div class="autocomplete-wrap bsim-enemy-ac">
                <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
              </div>
            </div>
            ${_numField(t('battlesim114.ui.enemy_strength'), `${stateKey}-enemy-strength`)}
            ${_numField(t('battlesim114.ui.enemy_life'), `${stateKey}-enemy-life`)}
            ${_numField(t('battlesim114.ui.enemy_life_max'), `${stateKey}-enemy-lifemax`)}
            <div id="${stateKey}-group-target" hidden></div>
          </div>
          <div id="${stateKey}-status" class="bsim-status"></div>
          <div class="inv-modal-ftr">
            <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${t('battlesim114.btn.round')}</button>
            <button id="${stateKey}-reset" class="inv-add-btn">${t('battlesim114.btn.reset')}</button>
          </div>
        </div>
        <div class="bsim-col bsim-col-right">
          <details class="bsim-history">
            <summary id="${stateKey}-history-summary">${t('battlesim114.history.summary', { n: 0 })}</summary>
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

  btn.addEventListener('click', openSim114);
  document.getElementById(`${stateKey}-close`).addEventListener('click', closeSim114);
  let _mdOnOverlay = false;
  overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
  overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim114(); });
  registerPanelShortcut('KeyS', {
    getButton:  () => btn,
    getOverlay: () => overlay,
    otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${stateKey}-overlay`),
    open:  openSim114,
    close: closeSim114,
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim114();
  });

  document.getElementById(`${stateKey}-round`).addEventListener('click', _runRound);
  document.getElementById(`${stateKey}-reset`).addEventListener('click', _resetBattle);

  document.getElementById(`${stateKey}-roll`).addEventListener('click', () => {
    const d = _data();
    if (!d || d.rolled) return;
    d.strengthInitial = Math.ceil(_pick() / 2) + 10;
    d.lifeInitial      = _pick() + 20;
    d.strength = d.strengthInitial;
    d.life     = d.lifeInitial;
    d.rolled   = true;
    _appendLog(d, t('battlesim114.log.rolled'));
    saveState();
    _renderAll();
  });

  document.getElementById(`${stateKey}-fast-boots`).addEventListener('change', e => {
    const d = _data();
    if (!d) return;
    d.fastBoots = e.target.checked;
    saveState();
  });

  for (const modifier of ['gauntlet', 'gold-mail', 'elixir', 'unarmed', 'first-hit']) {
    document.getElementById(`${stateKey}-${modifier}`).addEventListener('change', event => {
      const d = _data();
      if (!d) return;
      d.modifiers ||= {};
      d.modifiers[modifier] = event.target.checked;
      saveState();
    });
  }

  document.getElementById(`${stateKey}-enemy-pick`).addEventListener('input', e => {
    const d = _data();
    if (!d) return;
    d.enemy.name = e.target.value;
    saveState();
  });
  document.getElementById(`${stateKey}-group-target`).addEventListener('click', event => {
    const button = event.target.closest('button[data-target]');
    const d = _data();
    if (!button || !d?.group || d.combatOutcome) return;
    d.group.target = Number(button.dataset.target);
    saveState();
    _renderInputs(true);
  });
  _setupAutocomplete(`${stateKey}-enemy-pick`, `${stateKey}-enemy-pick-dropdown`, enemy => {
    const d = _data();
    if (!d) return;
    d.enemy.name        = enemy.name;
    d.enemy.strength     = enemy.attack ?? 0;
    d.enemy.life         = enemy.hp ?? 0;
    d.enemy.lifeMax      = enemy.hp ?? 0;
    delete d.group;
    if (Array.isArray(enemy.stats?.members) && enemy.stats.members.length) {
      const members = enemy.stats.members.map(member => ({ ...member, lifeMax: member.life }));
      d.group = { members, target: 0, victoryCount: enemy.stats.victoryCount };
      d.enemy.lifeMax = members.reduce((sum, member) => sum + member.lifeMax, 0);
      d.enemy.life = d.enemy.lifeMax;
    }
    d.roundsThisBattle   = 0;
    delete d.combatOutcome;
    delete d.combatDamage;
    d.modifiers ||= {};
    d.modifiers.unarmed = Boolean(enemy.stats?.unarmed);
    d.modifiers['first-hit'] = Boolean(enemy.stats?.firstHit);
    saveState();
    _renderInputs(true);
  });

  const fieldMap = {
    [`${stateKey}-strength`]: ['strength'], [`${stateKey}-strengthmax`]: ['strengthInitial'],
    [`${stateKey}-life`]: ['life'], [`${stateKey}-lifemax`]: ['lifeInitial'],
    [`${stateKey}-enemy-strength`]: ['enemy', 'strength'], [`${stateKey}-enemy-life`]: ['enemy', 'life'], [`${stateKey}-enemy-lifemax`]: ['enemy', 'lifeMax'],
  };
  for (const [id, path] of Object.entries(fieldMap)) {
    const input = document.getElementById(id);
    input.addEventListener('change', () => {
      const d = _data();
      if (!d) return;
      const val = parseInt(input.value, 10) || 0;
      if (path.length === 1) d[path[0]] = Math.max(0, val);
      else d[path[0]][path[1]] = Math.max(0, val);
      if (!d.rolled && d.strength > 0 && d.life > 0) {
        d.strengthInitial ||= d.strength;
        d.lifeInitial ||= d.life;
        d.rolled = true;
      }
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

return { init:initSim114, render:renderSim114, setVisible:setSim114Visible };
}
