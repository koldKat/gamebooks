import { MEDI_KIT_CAPACITY, MEDI_KIT_HEAL, definition } from './definition.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { canUseMediKit, createEffects } from './effects.js';

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

let englishRoster;
function loadEnglishRoster() {
  englishRoster ??= apiFetch('/api/books/276/enemies').then(response => {
    if (!response.ok) throw new Error('Freeway Warrior combat data is unavailable');
    return response.json();
  }).catch(error => {
    englishRoster = null;
    throw error;
  });
  return englishRoster;
}

function isCombatTable(chart) {
  return Array.isArray(chart) && chart.length === 10 && chart.every(row =>
    Array.isArray(row) && row.length === 13 && row.every(pair =>
      Array.isArray(pair) && pair.length === 2 && pair.every(value =>
        value === 'K' || Number.isInteger(value) && value >= 0)));
}

export function createFreewayWarriorPanel(definition) {
  const { stateKey, i18nPrefix } = definition;
  const t = (key, values) => translate(key.replace(/^battlesim276\./, i18nPrefix + '.'), values);
  let combatTable;
  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({
    COMBAT_TABLE: combatTable, MEDI_KIT_HEAL, SVG_SKULL, SVG_TROPHY, _appendLog, _checkBattleEnd, _data,
    _enemyName, _enemyNameSafe, _pick10, _pickRow, _ratioCol, _recordOutcome, _renderAll,
    currentPlaythrough, escapeHtml, saveState, stateKey, t,
  });
  const { _data, _appendLog, _recordOutcome } = createState(simulatorContext);
  const { _ratioCol, _pickRow, _pick10, _enemyName, _enemyNameSafe, _effectiveSkill, _runRound, _evade, _checkBattleEnd, _resetBattle, canEvade } = createCombat(simulatorContext);
  const { _useMediKit } = createEffects(simulatorContext);
  const isFighting = d => d.roundsThisBattle > 0 && d.endurance > 0 && d.enemy.endurance > 0 && !d.encounterResolved;
  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${definition.id}/enemies`);
      if (res.ok) _enemyList = await res.json();
    } catch (_) {
      // The next activation can retry without losing the current fight.
    }
    return _enemyList ?? [];
  }

  async function loadData() {
    const source = await loadEnglishRoster();
    const chart = source.find(row => row.stats?.combatTable)?.stats.combatTable;
    if (!isCombatTable(chart)) throw new Error('Invalid or missing Freeway Warrior combat table');
    combatTable = chart;
    if (definition.id === 276) _enemyList = source;
    else await _loadEnemyList();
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
      `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('battlesim276.ui.ac_stats', { skill: e.attack ?? '?', endurance: e.hp ?? '?' })}</span></li>`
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
    _setVal(`${stateKey}-cs`, d.combatSkill);
    _setVal(`${stateKey}-csmax`, d.combatSkillInitial);
    _setVal(`${stateKey}-en`, d.endurance);
    _setVal(`${stateKey}-enmax`, d.enduranceInitial);
    _setVal(`${stateKey}-atkmod`, d.attackModifier);
    _setVal(`${stateKey}-weapon`, d.weaponBonus);
    _setVal(`${stateKey}-medikit`, d.mediKitUnits);
    _setVal(`${stateKey}-enemy-skill`, d.enemy.skill);
    _setVal(`${stateKey}-enemy-en`, d.enemy.endurance);
    _setVal(`${stateKey}-enemy-enmax`, d.enemy.enduranceMax);
    _setVal(`${stateKey}-ratio`, d.ratio);
    if (!skipEnemyPick) _setVal(`${stateKey}-enemy-pick`, d.enemy.name);

    const recoveryButton = document.getElementById(`${stateKey}-use-medikit`);
    recoveryButton.disabled = !canUseMediKit(d);
    const fighting = isFighting(d);
    for (const field of ['cs', 'csmax', 'en', 'enmax', 'atkmod', 'weapon', 'enemy-pick', 'enemy-skill', 'enemy-en', 'enemy-enmax']) {
      const input = document.getElementById(`${stateKey}-${field}`);
      input.disabled = fighting;
      input.parentElement.querySelectorAll('.inv-qty-btn').forEach(button => { button.disabled = fighting; });
    }

    const rollBtn = document.getElementById(`${stateKey}-roll`);
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('battlesim276.btn.rolled') : t('battlesim276.btn.roll');

    const status = document.getElementById(`${stateKey}-status`);
    if (!d.rolled) {
      status.textContent = t('battlesim276.status.not_ready');
    } else if (d.endurance <= 0) {
      status.textContent = t('battlesim276.status.fallen');
    } else if (d.enemy.endurance <= 0 && d.enemy.enduranceMax > 0) {
      status.textContent = t('battlesim276.status.defeated', { enemy: _enemyName(d) });
    } else if (d.encounterResolved) {
      status.textContent = t('battlesim276.status.exchange_resolved');
    } else {
      status.textContent = '';
    }
    document.getElementById(`${stateKey}-round`).disabled = !d.rolled || d.endurance <= 0 || d.enemy.endurance <= 0 || d.encounterResolved;
    const evadeButton = document.getElementById(`${stateKey}-evade`);
    if (evadeButton) {
      evadeButton.hidden = !d.enemy.rules?.canEvade;
      evadeButton.disabled = !canEvade(d);
    }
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
    sumEl.textContent = t('battlesim276.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim276.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim276.history.won') : t('battlesim276.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${date}</span>
      </div>`;
    }).join('');
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function render() {
    const overlay = document.getElementById(`${stateKey}-overlay`);
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { closePanel(); return; }
    _renderAll();
  }

  function openPanel() {
    if (!_data()) {
      showAlert(t('battlesim.no_active_playthrough'));
      return;
    }
    _renderAll();
    document.getElementById(`${stateKey}-overlay`).classList.add('active');
  }

  function closePanel() {
    document.getElementById(`${stateKey}-overlay`)?.classList.remove('active');
  }

  function setVisible(visible) {
    const btn = document.getElementById(`${stateKey}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closePanel();
  }

  // ── Init ──────────────────────────────────────────────────────────────────────

  function init() {
    const overlay = document.createElement('div');
    overlay.id        = `${stateKey}-overlay`;
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim276.ui.title')}</span>
          <button id="${stateKey}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${stateKey}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim276.btn.roll')}</button>
              </div>
              ${_numField(t('battlesim276.ui.cs'), `${stateKey}-cs`)}
              ${_numField(t('battlesim276.ui.cs_initial'), `${stateKey}-csmax`)}
              ${_numField(t('battlesim276.ui.en'), `${stateKey}-en`)}
              ${_numField(t('battlesim276.ui.en_initial'), `${stateKey}-enmax`)}
              ${_numField(t('battlesim276.ui.atkmod'), `${stateKey}-atkmod`)}
            ${_numField(t('battlesim276.ui.weapon'), `${stateKey}-weapon`)}
            ${_numField(t('battlesim276.ui.medikit'), `${stateKey}-medikit`)}
              <div class="inv-edit-row">
              <button id="${stateKey}-use-medikit" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim276.btn.medikit')}</button>
              </div>
            </div>
            <div class="bsim-side">
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim276.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                  <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim276.ui.enemy_cs'), `${stateKey}-enemy-skill`)}
              ${_numField(t('battlesim276.ui.enemy_en'), `${stateKey}-enemy-en`)}
              ${_numField(t('battlesim276.ui.enemy_en_max'), `${stateKey}-enemy-enmax`)}
              ${_numField(t('battlesim276.ui.ratio'), `${stateKey}-ratio`, null, true)}
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${t('battlesim276.btn.round')}</button>
              ${definition.supportsEvasion ? `<button id="${stateKey}-evade" class="inv-add-btn" type="button" hidden>${t('battlesim276.btn.evade')}</button>` : ''}
              <button id="${stateKey}-reset" class="inv-add-btn">${t('battlesim276.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history">
              <summary id="${stateKey}-history-summary">${t('battlesim276.history.summary', { n: 0 })}</summary>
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

    btn.addEventListener('click', openPanel);
    document.getElementById(`${stateKey}-close`).addEventListener('click', closePanel);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closePanel(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${stateKey}-overlay`),
      open:  openPanel,
      close: closePanel,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closePanel();
    });

    document.getElementById(`${stateKey}-round`).addEventListener('click', _runRound);
    document.getElementById(`${stateKey}-evade`)?.addEventListener('click', _evade);
    document.getElementById(`${stateKey}-reset`).addEventListener('click', _resetBattle);
    document.getElementById(`${stateKey}-use-medikit`).addEventListener('click', _useMediKit);

    document.getElementById(`${stateKey}-roll`).addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled) return;
      d.combatSkillInitial = _pick10() + 10;
      d.enduranceInitial   = _pick10() + 20;
    d.mediKitUnits = (_pick10() || 10) + 2;
      d.combatSkill = d.combatSkillInitial;
      d.endurance   = d.enduranceInitial;
      d.rolled = true;
      d.ratio  = _effectiveSkill(d) - d.enemy.skill;
      _appendLog(d, t('battlesim276.log.rolled', { cs: d.combatSkillInitial, en: d.enduranceInitial }));
      saveState();
      _renderAll();
    });

    document.getElementById(`${stateKey}-enemy-pick`).addEventListener('input', e => {
      const d = _data();
      if (!d || isFighting(d)) return;
      d.enemy.name = e.target.value;
      delete d.enemy.rules;
      delete d.enemy.nextEnemy;
      delete d.startingEnemy;
      d.roundsThisBattle = 0;
      d.encounterResolved = false;
      d.ratio = _effectiveSkill(d) - d.enemy.skill;
      saveState();
      _renderInputs(true);
    });
    _setupAutocomplete(`${stateKey}-enemy-pick`, `${stateKey}-enemy-pick-dropdown`, enemy => {
      const d = _data();
      if (!d || isFighting(d)) return;
      d.enemy = {
        name: enemy.name,
        skill: enemy.attack ?? 0,
        endurance: enemy.hp ?? 0,
        enduranceMax: enemy.hp ?? 0,
        rules: enemy.stats?.rules,
        nextEnemy: enemy.stats?.nextEnemy,
      };
      d.startingEnemy = d.enemy.nextEnemy ? { ...d.enemy } : null;
      d.roundsThisBattle = 0;
      d.encounterResolved = false;
      d.ratio = _effectiveSkill(d) - d.enemy.skill;
      saveState();
      _renderInputs(true);
    });

    const fieldMap = {
      [`${stateKey}-cs`]: ['combatSkill'], [`${stateKey}-csmax`]: ['combatSkillInitial'],
      [`${stateKey}-en`]: ['endurance'], [`${stateKey}-enmax`]: ['enduranceInitial'],
      [`${stateKey}-atkmod`]: ['attackModifier'],
      [`${stateKey}-weapon`]: ['weaponBonus'], [`${stateKey}-medikit`]: ['mediKitUnits'],
      [`${stateKey}-enemy-skill`]: ['enemy', 'skill'], [`${stateKey}-enemy-en`]: ['enemy', 'endurance'], [`${stateKey}-enemy-enmax`]: ['enemy', 'enduranceMax'],
    };
    for (const [id, path] of Object.entries(fieldMap)) {
      const input = document.getElementById(id);
      input.addEventListener('change', () => {
        const d = _data();
        if (!d || input.disabled) return;
        const allowNegative = id === `${stateKey}-atkmod`;
        const max = id === `${stateKey}-medikit` ? MEDI_KIT_CAPACITY : Number.MAX_SAFE_INTEGER;
        const parsed = Number.parseInt(input.value, 10) || 0;
        const val = allowNegative ? parsed : Math.max(0, Math.min(max, parsed));
        if (path.length === 1) d[path[0]] = val;
        else d[path[0]][path[1]] = val;
        d.ratio = _effectiveSkill(d) - d.enemy.skill;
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

  function _numField(label, id, width, readonly) {

    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <div class="inv-qty-wrap">
          ${readonly ? '' : `<button class="inv-qty-btn" data-id="${id}" data-delta="-1">−</button>`}
          <input id="${id}" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric"${readonly ? ' readonly' : ''}${width ? ` style="width:${width}"` : ''}>
          ${readonly ? '' : `<button class="inv-qty-btn" data-id="${id}" data-delta="1">+</button>`}
        </div>
      </div>`;
  }

  return { init, render, setVisible, loadData };
}

export const { init: initSim276, render: renderSim276, setVisible: setSim276Visible, loadData } = createFreewayWarriorPanel(definition);
export { initSim276 as init, renderSim276 as render, setSim276Visible as setVisible };
