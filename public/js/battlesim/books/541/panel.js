import { definition } from './definition.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { bindTerrorsEncounters, terrorsEncounterControls } from './encounter-panel.js';
import { loadRosterDataset } from '../../roster-data.js';

// Battle Simulator (Terrors Out of Time, book 541)
// Conflict target = 7+attacker-defender-(attacker>defender ? 1 : 0).
// Targets below 2 fail automatically; above 11 succeed. Double-one doubles damage.
// Repeated rounds generalize the source's mostly single-check encounters; either health pool can
// end play.

import { currentPlaythrough, saveState, apiFetch, currentBookId } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

export function connectTerrorsPanel(edition) {
  const { id: bookId, stateKey } = edition;
  let printed;
  const tk = (key, params) => t(`${edition.i18nPrefix}.${key}`, params);
  const simulatorContext = () => ({
    bookId, stateKey, currentBookId, currentPlaythrough, escapeHtml, saveState, t, tk,
    SVG_SKULL, SVG_TROPHY, _data, _notReady, _appendLog, _battleOver, _recordOutcome,
    _conflictTarget, _roll1d6, _roll2d6pair, _enemyName, _enemyNameSafe, _playerAttr,
    _enemyDefeated, _playerDefeated, _hasEnemy, _applyDamage, _renderAll,
  });
  const { _data, _notReady, _appendLog, _battleOver, _recordOutcome } = createState(simulatorContext);
  const {
    _conflictTarget, _roll1d6, _roll2d6pair, _enemyName, _enemyNameSafe, _playerAttr,
    _enemyDefeated, _playerDefeated, _hasEnemy, _applyDamage, _runRound, _resetBattle,
  } = createCombat(simulatorContext);

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(`${stateKey}-status`);
    if (!d || !el) return;
    const notReady = _notReady(d);
    if (notReady)                                  el.innerHTML = tk('status.not_ready');
    else if (_playerDefeated(d))                   el.innerHTML = `${SVG_SKULL} ${tk('status.fallen')}`;
    else if (_hasEnemy(d) && _enemyDefeated(d))    el.innerHTML = `${SVG_TROPHY} ${tk('status.victory')}`;
    else                                            el.innerHTML = '';
    document.getElementById(`${stateKey}-round`).disabled = _battleOver(d);
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(`${stateKey}-history-summary`);
    const listEl = document.getElementById(`${stateKey}-history-list`);
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = tk('history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${tk('history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? tk('history.won') : tk('history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${tk('history.details', { stamina: h.playerStamina, staminaMax: h.playerStaminaMax,
          endurance: h.playerEndurance, enduranceMax: h.playerEnduranceMax, date })}</span>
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

    document.getElementById(`${stateKey}-player-strength`).value  = d.player.strength;
    document.getElementById(`${stateKey}-player-dexterity`).value = d.player.dexterity;
    document.getElementById(`${stateKey}-player-mentality`).value = d.player.mentality;
    document.getElementById(`${stateKey}-player-stamina`).value      = Math.min(d.player.stamina, d.player.staminaInitial);
    document.getElementById(`${stateKey}-player-staminamax`).value   = d.player.staminaInitial;
    document.getElementById(`${stateKey}-player-endurance`).value    = Math.min(d.player.endurance, d.player.enduranceInitial);
    document.getElementById(`${stateKey}-player-endurancemax`).value = d.player.enduranceInitial;
    document.getElementById(`${stateKey}-player-weaponsta`).value = d.player.weaponSta;
    document.getElementById(`${stateKey}-player-weaponend`).value = d.player.weaponEnd;
    document.getElementById(`${stateKey}-attribute`).value = d.attribute;

    const rollBtn = document.getElementById(`${stateKey}-roll`);
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? tk('btn.rolled') : tk('btn.roll');

    document.getElementById(`${stateKey}-enemy-pick`).value = d.enemy.name;
    document.getElementById(`${stateKey}-enemy-value`).value = d.enemy.value;
    document.getElementById(`${stateKey}-enemy-sta`).value    = Math.min(d.enemy.sta, d.enemy.staMax);
    document.getElementById(`${stateKey}-enemy-stamax`).value = d.enemy.staMax;
    document.getElementById(`${stateKey}-enemy-end`).value    = Math.min(d.enemy.end, d.enemy.endMax);
    document.getElementById(`${stateKey}-enemy-endmax`).value = d.enemy.endMax;
    document.getElementById(`${stateKey}-enemy-weaponsta`).value = d.enemy.weaponSta;
    document.getElementById(`${stateKey}-enemy-weaponend`).value = d.enemy.weaponEnd;

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
    const d = _data();
    printed?.render(d);
    const active = printed?.inProgress(d);
    const overlay = document.getElementById(`${stateKey}-overlay`);
    for (const control of overlay.querySelectorAll(`[id^="${stateKey}-player-"], [data-id^="${stateKey}-player-"]`)) {
      control.disabled = active;
    }
    document.getElementById(`${stateKey}-roll`).disabled = active || d.rolled;
  }

  function render() {
    const overlay = document.getElementById(`${stateKey}-overlay`);
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { close(); return; }
    _renderAll();
  }

  function open() {
    if (!_data()) {
      showAlert(t('battlesim.no_active_playthrough'));
      return;
    }
    _renderAll();
    document.getElementById(`${stateKey}-overlay`).classList.add('active');
    void printed?.loadChoices();
  }

  function close() {
    document.getElementById(`${stateKey}-overlay`)?.classList.remove('active');
  }

  function setVisible(visible) {
    const btn = document.getElementById(`${stateKey}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) close();
  }

  // ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${bookId}/enemies`);
      if (!res.ok) return [];
      _enemyList = (await res.json()).filter(row => row.stats?.dataset !== 'TERRORS_ENCOUNTERS');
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
        `<li role="option" id="${stateKey}-enemy-pick-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${e.attack ?? '?'}</span></li>`
      ).join('');
      activeIdx = -1;
      dropdown.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }

    function select(enemy) {
      const d = _data();
      if (!d || !enemy) return;
      input.value = enemy.name;
      d.enemy.name = enemy.name;
      if (enemy.attack != null) d.enemy.value = enemy.attack;
      d.combatRulesVersion = 2;
      d.roundsThisBattle = 0;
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

  function init() {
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
              <div class="bsim-side-title">${tk('ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${stateKey}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${tk('btn.roll')}</button>
              </div>
              ${_numField(tk('ui.strength'), `${stateKey}-player-strength`)}
              ${_numField(tk('ui.dexterity'), `${stateKey}-player-dexterity`)}
              ${_numField(tk('ui.mentality'), `${stateKey}-player-mentality`)}
              ${_numField(tk('ui.stamina'), `${stateKey}-player-stamina`)}
              ${_numField(tk('ui.stamina_initial'), `${stateKey}-player-staminamax`)}
              ${_numField(tk('ui.endurance'), `${stateKey}-player-endurance`)}
              ${_numField(tk('ui.endurance_initial'), `${stateKey}-player-endurancemax`)}
              <div id="${stateKey}-custom-weapon">
                ${_numField(tk('ui.weapon_sta'), `${stateKey}-player-weaponsta`)}
                ${_numField(tk('ui.weapon_end'), `${stateKey}-player-weaponend`)}
                <div class="inv-edit-row">
                  <span class="inv-edit-label bsim-stat-label">${tk('ui.attribute')}</span>
                  <select id="${stateKey}-attribute" class="inv-edit-input">
                    <option value="strength">${tk('ui.strength')}</option>
                    <option value="dexterity">${tk('ui.dexterity')}</option>
                    <option value="mentality">${tk('ui.mentality')}</option>
                  </select>
                </div>
              </div>
            </div>
            ${terrorsEncounterControls(stateKey,tk)}
            <div class="bsim-side" id="${stateKey}-custom-enemy">
              <div class="bsim-side-title">${tk('ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${tk('ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                  <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(tk('ui.enemy_value'), `${stateKey}-enemy-value`)}
              ${_numField(tk('ui.stamina'), `${stateKey}-enemy-sta`)}
              ${_numField(tk('ui.stamina_max'), `${stateKey}-enemy-stamax`)}
              ${_numField(tk('ui.endurance'), `${stateKey}-enemy-end`)}
              ${_numField(tk('ui.endurance_max'), `${stateKey}-enemy-endmax`)}
              ${_numField(tk('ui.weapon_sta'), `${stateKey}-enemy-weaponsta`)}
              ${_numField(tk('ui.weapon_end'), `${stateKey}-enemy-weaponend`)}
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div class="inv-modal-ftr" id="${stateKey}-custom-actions">
              <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${tk('btn.round')}</button>
              <button id="${stateKey}-reset" class="inv-add-btn">${tk('btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history" open>
              <summary id="${stateKey}-history-summary">${tk('history.summary', { n: 0 })}</summary>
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

    btn.addEventListener('click', open);
    document.getElementById(`${stateKey}-close`).addEventListener('click', close);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) close(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${stateKey}-overlay`),
      open:  open,
      close: close,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) close();
    });

    document.getElementById(`${stateKey}-round`).addEventListener('click', _runRound);
    document.getElementById(`${stateKey}-reset`).addEventListener('click', _resetBattle);

    document.getElementById(`${stateKey}-roll`).addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled || printed?.inProgress(d)) return;
      d.player.strength  = _roll1d6() + 3;
      d.player.dexterity = _roll1d6() + 3;
      d.player.mentality = _roll1d6() + 3;
      d.player.staminaInitial   = d.player.strength * 2;
      d.player.enduranceInitial = d.player.mentality * 2;
      d.player.stamina   = d.player.staminaInitial;
      d.player.endurance = d.player.enduranceInitial;
      d.rolled = true;
      _appendLog(d, tk('log.rolled', {
        strength: d.player.strength, dexterity: d.player.dexterity, mentality: d.player.mentality,
        stamina: d.player.staminaInitial, endurance: d.player.enduranceInitial,
      }));
      saveState();
      _renderAll();
    });

    document.getElementById(`${stateKey}-attribute`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.attribute = e.target.value;
      saveState();
    });

    document.getElementById(`${stateKey}-enemy-pick`).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemy.name = e.target.value;
      saveState();
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [`${stateKey}-player-strength`]:    ['player', 'strength'],
      [`${stateKey}-player-dexterity`]:   ['player', 'dexterity'],
      [`${stateKey}-player-mentality`]:   ['player', 'mentality'],
      [`${stateKey}-player-stamina`]:     ['player', 'stamina'],
      [`${stateKey}-player-staminamax`]:  ['player', 'staminaInitial'],
      [`${stateKey}-player-endurance`]:   ['player', 'endurance'],
      [`${stateKey}-player-endurancemax`]:['player', 'enduranceInitial'],
      [`${stateKey}-player-weaponsta`]:   ['player', 'weaponSta'],
      [`${stateKey}-player-weaponend`]:   ['player', 'weaponEnd'],
      [`${stateKey}-enemy-value`]:        ['enemy', 'value'],
      [`${stateKey}-enemy-sta`]:          ['enemy', 'sta'],
      [`${stateKey}-enemy-stamax`]:       ['enemy', 'staMax'],
      [`${stateKey}-enemy-end`]:          ['enemy', 'end'],
      [`${stateKey}-enemy-endmax`]:       ['enemy', 'endMax'],
      [`${stateKey}-enemy-weaponsta`]:    ['enemy', 'weaponSta'],
      [`${stateKey}-enemy-weaponend`]:    ['enemy', 'weaponEnd'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d || printed?.inProgress(d)) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      val = Math.max(0, val);
      if (id === `${stateKey}-player-stamina`) val = Math.min(val, d.player.staminaInitial);
      if (id === `${stateKey}-player-endurance`) val = Math.min(val, d.player.enduranceInitial);
      if (id === `${stateKey}-enemy-sta`) val = Math.min(val, d.enemy.staMax);
      if (id === `${stateKey}-enemy-end`) val = Math.min(val, d.enemy.endMax);
      d[map[0]][map[1]] = val;
      if (id === `${stateKey}-player-staminamax`) d.player.stamina = Math.min(d.player.stamina, val);
      if (id === `${stateKey}-player-endurancemax`) d.player.endurance = Math.min(d.player.endurance, val);
      if (id === `${stateKey}-enemy-stamax`) d.enemy.sta = Math.min(d.enemy.sta, val);
      if (id === `${stateKey}-enemy-endmax`) d.enemy.end = Math.min(d.enemy.end, val);
      saveState();
      _renderAll();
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
    printed = bindTerrorsEncounters({
      stateKey, text: tk, data: _data, appendLog: _appendLog, save: saveState,
      escapeHtml, refresh: render, alert: showAlert,
      load: () => loadRosterDataset(bookId, 'TERRORS_ENCOUNTERS', apiFetch),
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
  return { init, render, setVisible };
}

export const { init, render, setVisible } = connectTerrorsPanel(definition);
export { init as initSim541, render as renderSim541, setVisible as setSim541Visible };
