import { WEAPONS } from './weapons.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { createEffects } from './effects.js';
import { currentPlaythrough, saveState } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

export function createZombiesBookPanel(definition) {
  const { stateKey, i18nPrefix } = definition;
  const id = suffix => `${stateKey}-${suffix}`;
  const element = suffix => document.getElementById(id(suffix));
  const bookText = (key, vars) => t(`${i18nPrefix}.${key}`, vars);

  const state = createState(context);
  const combat = createCombat(context);
  const effects = createEffects(context);
  const { _data } = state;
  const { _setMode, _pickWeapon, _startBattle, _round, _throwGrenade } = combat;
  const { _useMedkit } = effects;

  function context() {
    return {
      ...state, ...combat, ...effects, stateKey, currentPlaythrough, saveState,
      _renderAll, SVG_SKULL, SVG_TROPHY, WEAPONS, t: bookText,
    };
  }

  // ── Render ───────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d = _data();
    const el = element('status');
    if (!d || !el) return;
    if (d.over) {
      if (d.winner === 'player') el.innerHTML = bookText('status.victory', { trophy: SVG_TROPHY });
      else el.innerHTML = bookText('status.fallen', { skull: SVG_SKULL });
    } else {
      el.innerHTML = '';
    }
    element('round').disabled = d.over || !d.started;
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;
    const hordeEls = element('horde-fields');
    const duelEls = element('duel-fields');
    if (hordeEls) hordeEls.style.display = d.mode === 'horde' ? '' : 'none';
    if (duelEls) duelEls.style.display = d.mode === 'duel' ? '' : 'none';
    element('mode').value = d.mode;
    element('player-stamina').value = d.playerStamina;
    element('player-stamina-max').value = d.playerStaminaMax;
    element('medkit-amount').value = d.medkitAmount;

    element('weapon-pick').innerHTML = _weaponOptionsHtml(d.weaponId);
    element('dice-n').value = d.diceN;
    element('dice-sides').value = d.diceSides;
    element('dice-mod').value = d.diceMod;
    element('custom-dice-row').style.display = d.weaponId === 'custom' ? '' : 'none';
    element('enemy-count').value = d.enemyCount;
    element('retaliation').value = d.retaliation;

    element('duel-enemy-stamina').value = d.duelEnemyStamina;
    element('duel-enemy-stamina-max').value = d.duelEnemyStaminaMax;
    element('duel-player-mod').value = d.duelPlayerDiceMod;
    element('duel-enemy-mod').value = d.duelEnemyDiceMod;
    _renderStatus();
  }

  function _renderHistory() {
    const d = _data();
    const sumEl = element('history-summary');
    const listEl = element('history-list');
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = bookText('history.summary', { n: d.history.length });
    if (!d.history.length) { listEl.innerHTML = `<div class="bsim-history-empty">${bookText('history.empty')}</div>`; return; }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? bookText('history.won') : bookText('history.lost');
      const modeLabel = h.mode === 'duel' ? bookText('mode.duel') : bookText('mode.horde');
      const date = new Date(h.ts).toLocaleDateString(definition.language === 'bg' ? 'bg-BG' : 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row"><span>${icon} ${escapeHtml(modeLabel)} - ${result}</span><span class="bsim-history-meta">${date}</span></div>`;
    }).join('');
  }

  function _renderLog() {
    const d = _data();
    const el = element('log');
    if (!el || !d) return;
    el.innerHTML = d.log.filter(Boolean).slice().reverse().join('<br>');
  }

  function _renderAll() { _renderInputs(); _renderLog(); _renderHistory(); }

  function render() {
    const overlay = element('overlay');
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { close(); return; }
    _renderAll();
  }

  function open() {
    if (!_data()) { showAlert(t('battlesim.no_active_playthrough')); return; }
    _renderAll();
    element('overlay').classList.add('active');
  }

  function close() { element('overlay')?.classList.remove('active'); }

  function setVisible(visible) {
    const btn = element('btn');
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) close();
  }

  // ── Init ─────────────────────────────────────────────────────────────────

  function init() {
    const overlay = document.createElement('div');
    overlay.id = id('overlay');
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${bookText('ui.title')}</span>
          <button id="${id('close')}" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${bookText('ui.mode')}</span>
                <select id="${id('mode')}" class="inv-edit-input">
                  <option value="horde">${bookText('mode.horde')}</option>
                  <option value="duel">${bookText('mode.duel')}</option>
                </select>
              </div>
              <div class="bsim-side-title">${bookText('ui.you')}</div>
              ${_numField(bookText('ui.stamina'), id('player-stamina'))}
              ${_numField(bookText('ui.stamina_max'), id('player-stamina-max'))}
              ${_numField(bookText('ui.medkit_amount'), id('medkit-amount'))}
              <div class="inv-modal-ftr">
                <button id="${id('medkit')}" class="inv-add-btn">${bookText('btn.medkit')}</button>
              </div>
            </div>
            <div id="${id('horde-fields')}" class="bsim-side">
              <div class="bsim-side-title">${bookText('ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${bookText('ui.pick')}</span>
                <select id="${id('weapon-pick')}" class="inv-edit-input"></select>
              </div>
              <div id="${id('custom-dice-row')}">
                ${_numField(bookText('ui.dice_n'), id('dice-n'))}
                ${_numField(bookText('ui.dice_sides'), id('dice-sides'))}
                ${_numField(bookText('ui.dice_mod'), id('dice-mod'))}
              </div>
              ${_numField(bookText('ui.enemy_count'), id('enemy-count'))}
              ${_numField(bookText('ui.retaliation'), id('retaliation'))}
              <div class="inv-modal-ftr">
                <button id="${id('grenade')}" class="inv-add-btn">${bookText('btn.grenade')}</button>
              </div>
            </div>
            <div id="${id('duel-fields')}" class="bsim-side">
              <div class="bsim-side-title">${bookText('ui.duel_enemy')}</div>
              ${_numField(bookText('ui.stamina'), id('duel-enemy-stamina'))}
              ${_numField(bookText('ui.stamina_max'), id('duel-enemy-stamina-max'))}
              ${_numField(bookText('ui.your_mod'), id('duel-player-mod'))}
              ${_numField(bookText('ui.enemy_mod'), id('duel-enemy-mod'))}
            </div>
            <div id="${id('status')}" class="bsim-status"></div>
            <div class="inv-modal-ftr bsim-action-grid">
              <button id="${id('round')}" class="inv-add-btn bsim-action-primary">${bookText('btn.round')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${id('start')}" class="inv-add-btn">${bookText('btn.start')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history" open>
              <summary id="${id('history-summary')}">${bookText('history.summary', { n: 0 })}</summary>
              <div id="${id('history-list')}" class="bsim-history-list"></div>
            </details>
            <div id="${id('log')}" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id = id('btn');
    btn.innerHTML = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', open);
    element('close').addEventListener('click', close);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) close(); });
    registerPanelShortcut('KeyS', {
      getButton: () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(overlayId => overlayId !== overlay.id),
      open: open,
      close: close,
    });

    element('mode').addEventListener('change', e => _setMode(e.target.value));
    element('weapon-pick').addEventListener('change', e => _pickWeapon(e.target.value));
    element('start').addEventListener('click', _startBattle);
    element('round').addEventListener('click', _round);
    element('grenade').addEventListener('click', _throwGrenade);
    element('medkit').addEventListener('click', _useMedkit);

    const fieldMap = {
      [id('player-stamina')]: (d, v) => { d.playerStamina = v; },
      [id('player-stamina-max')]: (d, v) => { d.playerStaminaMax = v; },
      [id('medkit-amount')]: (d, v) => { d.medkitAmount = v; },
      [id('dice-n')]: (d, v) => { d.diceN = v; },
      [id('dice-sides')]: (d, v) => { d.diceSides = v; },
      [id('dice-mod')]: (d, v) => { d.diceMod = v; },
      [id('enemy-count')]: (d, v) => { d.enemyCount = v; },
      [id('retaliation')]: (d, v) => { d.retaliation = v; },
      [id('duel-enemy-stamina')]: (d, v) => { d.duelEnemyStamina = v; },
      [id('duel-enemy-stamina-max')]: (d, v) => { d.duelEnemyStaminaMax = v; },
      [id('duel-player-mod')]: (d, v) => { d.duelPlayerDiceMod = v; },
      [id('duel-enemy-mod')]: (d, v) => { d.duelEnemyDiceMod = v; },
    };
    // Allow signed dice modifiers, unlike ordinary quantity fields.
    const signedFields = new Set([id('dice-mod'), id('duel-player-mod'), id('duel-enemy-mod')]);

    overlay.querySelectorAll('.inv-qty-btn').forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const d = _data();
        if (!d) return;
        const id = btnEl.dataset.id;
        const delta = Number(btnEl.dataset.delta);
        const input = document.getElementById(id);
        const min = signedFields.has(id) ? -99 : 0;
        const val = Math.max(min, (parseInt(input.value, 10) || 0) + delta);
        input.value = val;
        if (fieldMap[id]) fieldMap[id](d, val);
        saveState();
        _renderStatus();
      });
    });

    overlay.querySelectorAll('.inv-qty-input').forEach(input => {
      input.addEventListener('change', () => {
        const d = _data();
        if (!d) return;
        const min = signedFields.has(input.id) ? -99 : 0;
        const val = Math.max(min, parseInt(input.value, 10) || 0);
        input.value = val;
        if (fieldMap[input.id]) fieldMap[input.id](d, val);
        saveState();
        _renderStatus();
      });
    });
  }

  function _weaponOptionsHtml(selectedId) {

    return WEAPONS.map(w => `<option value="${w.id}" ${w.id === selectedId ? 'selected' : ''}>${escapeHtml(bookText(w.nameKey))}</option>`).join('');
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
