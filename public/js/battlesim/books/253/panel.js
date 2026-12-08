import { definition, MAX_PROVISIONS, PROVISIONS_HEAL } from './definition.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { createEffects } from './effects.js';

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

// Both editions use the same controls and rules, with separate DOM and saved-state keys.
export function createMagehunterPanel({ id, stateKey, i18nPrefix }) {
  const idFor = suffix => `${stateKey}-${suffix}`;
  const msg = (key, values) => t(`${i18nPrefix}.${key}`, values);

  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({
    MAX_PROVISIONS, PROVISIONS_HEAL, SVG_SKULL, SVG_TROPHY,
    _appendLog, _data, _enemyName, _enemyNameSafe, _notReady, _recordOutcome, _renderAll, _roll2d6,
    currentPlaythrough, escapeHtml, saveState, showAlert, msg, stateKey,
  });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext);
  const { _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _runRound, _testLuck, _skipLuck, _resetBattle } = createCombat(simulatorContext);
  const { _eatProvisions } = createEffects(simulatorContext);
  // END SIMULATOR WIRING

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(idFor('status'));
    if (!d || !el) return;
    const notReady = _notReady(d);
    const hasEnemy = d.enemy.staminaMax > 0;
    if (notReady)                                    el.innerHTML = msg('status.not_ready');
    else if (d.player.stamina <= 0)                   el.innerHTML = `${SVG_SKULL} ${msg('status.fallen')}`;
    else if (hasEnemy && d.enemy.stamina <= 0)         el.innerHTML = `${SVG_TROPHY} ${msg('status.victory')}`;
    else                                               el.innerHTML = '';
    const over = notReady || d.player.stamina <= 0 || (hasEnemy && d.enemy.stamina <= 0);
    document.getElementById(idFor('round')).disabled = over || !!d.pendingLuck;
    document.getElementById(idFor('luck-yes')).disabled = notReady || !d.pendingLuck || d.player.luck <= 0;
    document.getElementById(idFor('luck-no')).disabled  = notReady || !d.pendingLuck;
    document.getElementById(idFor('provisions')).disabled =
      notReady || d.player.provisionsLeft <= 0 || d.player.stamina >= d.player.staminaInitial ||
      (d.roundsThisBattle > 0 && d.player.stamina > 0 && d.enemy.stamina > 0);
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(idFor('history-summary'));
    const listEl = document.getElementById(idFor('history-list'));
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = msg('history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${msg('history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? msg('history.won') : msg('history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${msg('ui.stamina')} ${h.playerStamina}/${h.playerStaminaMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = document.getElementById(idFor('log'));
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    document.getElementById(idFor('player-skill')).value      = d.player.skill;
    document.getElementById(idFor('player-skillmax')).value   = d.player.skillInitial;
    document.getElementById(idFor('player-stamina')).value    = Math.min(d.player.stamina, d.player.staminaInitial);
    document.getElementById(idFor('player-staminamax')).value = d.player.staminaInitial;
    document.getElementById(idFor('player-luck')).value       = d.player.luck;
    document.getElementById(idFor('player-luckmax')).value    = d.player.luckInitial;

    const rollBtn = document.getElementById(idFor('roll'));
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? msg('btn.rolled') : msg('btn.roll');

    document.getElementById(idFor('provisions-left')).textContent = `${d.player.provisionsLeft}/${MAX_PROVISIONS}`;

    document.getElementById(idFor('enemy-pick')).value    = d.enemy.name;
    document.getElementById(idFor('enemy-skill')).value   = d.enemy.skill;
    document.getElementById(idFor('enemy-stamina')).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    document.getElementById(idFor('enemy-staminamax')).value = d.enemy.staminaMax;

    const pendingEl = document.getElementById(idFor('luck-prompt'));
    pendingEl.style.display = d.pendingLuck ? '' : 'none';

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function renderPanel() {
    const overlay = document.getElementById(idFor('overlay'));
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
    document.getElementById(idFor('overlay')).classList.add('active');
  }

  function closePanel() {
    document.getElementById(idFor('overlay'))?.classList.remove('active');
  }

  function setPanelVisible(visible) {
    const btn = document.getElementById(idFor('btn'));
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closePanel();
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

  function _setupEnemyAutocomplete() {
    const input    = document.getElementById(idFor('enemy-pick'));
    const dropdown = document.getElementById(idFor('enemy-pick-dropdown'));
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
        `<li role="option" id="${stateKey}-enemy-pick-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${msg('ui.skill')}: ${e.attack ?? '?'} ${msg('ui.stamina')}: ${e.hp ?? '?'}</span></li>`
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
      if (enemy.attack != null) d.enemy.skill = enemy.attack;
      if (enemy.hp != null)     { d.enemy.stamina = enemy.hp; d.enemy.staminaMax = enemy.hp; }
      d.roundsThisBattle = 0;
      d.pendingLuck = null;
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

  function initPanel() {
    const overlay = document.createElement('div');
    overlay.id        = idFor('overlay');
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
              <div class="bsim-side-title">${msg('ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${stateKey}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${msg('btn.roll')}</button>
              </div>
              ${_numField(msg('ui.skill'), idFor('player-skill'))}
              ${_numField(msg('ui.skill_initial'), idFor('player-skillmax'))}
              ${_numField(msg('ui.stamina'), idFor('player-stamina'))}
              ${_numField(msg('ui.stamina_initial'), idFor('player-staminamax'))}
              ${_numField(msg('ui.luck'), idFor('player-luck'))}
              ${_numField(msg('ui.luck_initial'), idFor('player-luckmax'))}
              <div class="inv-edit-row bsim-ae-row">
                <span class="inv-edit-label bsim-stat-label">${msg('ui.provisions')}</span>
                <span id="${stateKey}-provisions-left" class="bsim-ae-display"></span>
                <button id="${stateKey}-provisions" class="inv-edit-done bsim-ae-roll-btn" type="button">${msg('btn.provisions_eat', { n: PROVISIONS_HEAL })}</button>
              </div>
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${msg('ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${msg('ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                  <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(msg('ui.skill'), idFor('enemy-skill'))}
              ${_numField(msg('ui.stamina'), idFor('enemy-stamina'))}
              ${_numField(msg('ui.stamina_max'), idFor('enemy-staminamax'))}
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div id="${stateKey}-luck-prompt" class="inv-edit-row bsim-heal-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${msg('btn.luck_prompt')}</span>
              <button id="${stateKey}-luck-yes" class="inv-edit-done bsim-heal-btn" type="button">${msg('btn.luck_yes')}</button>
              <button id="${stateKey}-luck-no" class="inv-edit-done bsim-heal-btn" type="button">${msg('btn.luck_no')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${msg('btn.round')}</button>
              <button id="${stateKey}-reset" class="inv-add-btn">${msg('btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history" open>
              <summary id="${stateKey}-history-summary">${msg('history.summary', { n: 0 })}</summary>
              <div id="${stateKey}-history-list" class="bsim-history-list"></div>
            </details>
            <div id="${stateKey}-log" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = idFor('btn');
    btn.innerHTML     = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', openPanel);
    document.getElementById(idFor('close')).addEventListener('click', closePanel);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closePanel(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(overlayId => overlayId !== overlay.id),
      open:  openPanel,
      close: closePanel,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closePanel();
    });

    document.getElementById(idFor('round')).addEventListener('click', _runRound);
    document.getElementById(idFor('reset')).addEventListener('click', _resetBattle);
    document.getElementById(idFor('luck-yes')).addEventListener('click', _testLuck);
    document.getElementById(idFor('luck-no')).addEventListener('click', _skipLuck);
    document.getElementById(idFor('provisions')).addEventListener('click', _eatProvisions);

    document.getElementById(idFor('roll')).addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.skillInitial   = _roll1d6() + 6;
      d.player.staminaInitial = _roll2d6() + 12;
      d.player.luckInitial    = _roll1d6() + 6;
      d.player.skill   = d.player.skillInitial;
      d.player.stamina = d.player.staminaInitial;
      d.player.luck    = d.player.luckInitial;
      d.rolled = true;
      _appendLog(d, msg('log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial }));
      saveState();
      _renderAll();
    });

    document.getElementById(idFor('enemy-pick')).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemy.name = e.target.value;
      saveState();
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [idFor('player-skill')]:      ['player', 'skill'],
      [idFor('player-skillmax')]:   ['player', 'skillInitial'],
      [idFor('player-stamina')]:    ['player', 'stamina'],
      [idFor('player-staminamax')]: ['player', 'staminaInitial'],
      [idFor('player-luck')]:       ['player', 'luck'],
      [idFor('player-luckmax')]:    ['player', 'luckInitial'],
      [idFor('enemy-skill')]:       ['enemy', 'skill'],
      [idFor('enemy-stamina')]:        ['enemy', 'stamina'],
      [idFor('enemy-staminamax')]:     ['enemy', 'staminaMax'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      val = Math.max(0, val);
      if (id === idFor('player-skill')) val = Math.min(val, d.player.skillInitial);
      if (id === idFor('player-stamina')) val = Math.min(val, d.player.staminaInitial);
      if (id === idFor('player-luck')) val = Math.min(val, d.player.luckInitial);
      if (id === idFor('enemy-stamina')) val = Math.min(val, d.enemy.staminaMax);
      d[map[0]][map[1]] = val;
      if (id === idFor('player-skillmax')) d.player.skill = Math.min(d.player.skill, val);
      if (id === idFor('player-staminamax')) d.player.stamina = Math.min(d.player.stamina, val);
      if (id === idFor('player-luckmax')) d.player.luck = Math.min(d.player.luck, val);
      if (id === idFor('enemy-staminamax')) d.enemy.stamina = Math.min(d.enemy.stamina, val);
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

  return { init: initPanel, render: renderPanel, setVisible: setPanelVisible };
}

const legacyPanel = createMagehunterPanel(definition);
export const { init: initSim253, render: renderSim253, setVisible: setSim253Visible } = legacyPanel;
export { initSim253 as init, renderSim253 as render, setSim253Visible as setVisible };
