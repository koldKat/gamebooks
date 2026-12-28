import { formatDisplayDate } from '../../../core/date-format.js';
import { createState } from '../../books/877/state.js';
import { createCombat } from '../../books/877/combat.js';
import { currentPlaythrough, saveState } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { resolveGalacticEncounter } from "../galactic-giant.js";

export function createGalacticPanel(edition) {
  const { stateKey, i18nPrefix: prefix } = edition.definition;
  const { ROSTER } = edition;
  function _isFleeRequested() { return document.getElementById(`${stateKey}-flee`).checked; }

  const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, ROSTER, SVG_SKULL, SVG_TROPHY, _appendLog, _isFleeRequested, _data, _encounter, _encounterOptions, _fight, _numField, _pickEncounter, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _roll1d6, _roll2d6, _roll3d6, _rollEsper, _rollSila, _rollZhivot, close, currentPlaythrough, escapeHtml, getPlayBtnRow, init, open, registerPanelShortcut, render, resolveGalacticEncounter, saveState, setVisible, shortcutLabel, showAlert, t });
  const { _data, _appendLog, _recordOutcome } = createState(simulatorContext, stateKey);
  const { _roll1d6, _roll2d6, _roll3d6, _encounter, _fight, _rollSila, _rollZhivot, _rollEsper, _pickEncounter } = createCombat(simulatorContext, prefix);
  // Use each encounter's own comparison/roll rules; there is no uniform combat engine.
  // Enter current Strength/Life/Esper; life below 3 ends play.


  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // The database supplies each encounter's rules; the pure engine resolves them
  // against current character values and any saved pending duel.



  // ── Render ───────────────────────────────────────────────────────────────

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(`${stateKey}-history-summary`);
    const listEl = document.getElementById(`${stateKey}-history-list`);
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t(prefix + '.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t(prefix + '.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : (h.outcome === 'loss' ? SVG_SKULL : '');
      const result = h.outcome === 'win' ? t(prefix + '.history.won') : (h.outcome === 'loss' ? t(prefix + '.history.lost') : t(prefix + '.history.draw'));
      const date   = formatDisplayDate(h.ts);
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${date}</span>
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
    document.getElementById(`${stateKey}-encounter-pick`).innerHTML = _encounterOptions(d.encounterId);
    document.getElementById(`${stateKey}-player-sila`).value   = d.player.sila;
    document.getElementById(`${stateKey}-player-zhivot`).value = d.player.zhivot;
    document.getElementById(`${stateKey}-player-esper`).value  = d.player.esper;
    document.getElementById(`${stateKey}-encounter-pick`).disabled = !!d.pendingDuel;
    document.querySelectorAll(`#${stateKey}-overlay .inv-qty-input, #${stateKey}-overlay .inv-qty-btn, #${stateKey}-overlay .bsim-roll-btn`)
      .forEach(element => { element.disabled = !!d.pendingDuel; });
    document.getElementById(`${stateKey}-flee-row`).hidden = _encounter(d.encounterId).fleeBelowStrength === undefined;
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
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
  }

  function close() {
    document.getElementById(`${stateKey}-overlay`)?.classList.remove('active');
  }

  function setVisible(visible) {
    const btn = document.getElementById(`${stateKey}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) close();
  }

  // ── Init ─────────────────────────────────────────────────────────────────

  function init() {
    const overlay = document.createElement('div');
    overlay.id        = `${stateKey}-overlay`;
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t(prefix + '.ui.title')}</span>
          <button id="${stateKey}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${t(prefix + '.ui.you')}</div>
              ${_numField(t(prefix + '.ui.sila'), `${stateKey}-player-sila`, `${stateKey}-roll-sila`)}
              ${_numField(t(prefix + '.ui.zhivot'), `${stateKey}-player-zhivot`, `${stateKey}-roll-zhivot`)}
              ${_numField(t(prefix + '.ui.esper'), `${stateKey}-player-esper`, `${stateKey}-roll-esper`)}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t(prefix + '.ui.encounter')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t(prefix + '.ui.pick')}</span>
                <select id="${stateKey}-encounter-pick" class="inv-edit-input"></select>
              </div>
              <label id="${stateKey}-flee-row" hidden><input id="${stateKey}-flee" type="checkbox"> ${t(prefix + '.ui.flee')}</label>
            </div>
            <div class="inv-modal-ftr bsim-action-grid">
              <button id="${stateKey}-fight" class="inv-add-btn bsim-action-primary">${t(prefix + '.btn.fight')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history" open>
              <summary id="${stateKey}-history-summary">${t(prefix + '.history.summary', { n: 0 })}</summary>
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

    document.getElementById(`${stateKey}-encounter-pick`).addEventListener('change', e => _pickEncounter(e.target.value));
    document.getElementById(`${stateKey}-fight`).addEventListener('click', _fight);
    document.getElementById(`${stateKey}-roll-sila`).addEventListener('click', _rollSila);
    document.getElementById(`${stateKey}-roll-zhivot`).addEventListener('click', _rollZhivot);
    document.getElementById(`${stateKey}-roll-esper`).addEventListener('click', _rollEsper);

    overlay.querySelectorAll('.inv-qty-btn').forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const d = _data();
        if (!d) return;
        const id    = btnEl.dataset.id;
        const delta = Number(btnEl.dataset.delta);
        const input = document.getElementById(id);
        const val   = Math.max(0, (parseInt(input.value, 10) || 0) + delta);
        input.value = val;
        if (id === `${stateKey}-player-sila`)   d.player.sila = val;
        else if (id === `${stateKey}-player-zhivot`) d.player.zhivot = val;
        else if (id === `${stateKey}-player-esper`)  d.player.esper = val;
        saveState();
      });
    });

    overlay.querySelectorAll('.inv-qty-input').forEach(input => {
      input.addEventListener('change', () => {
        const d = _data();
        if (!d) return;
        const val = Math.max(0, parseInt(input.value, 10) || 0);
        input.value = val;
        const id = input.id;
        if (id === `${stateKey}-player-sila`)   d.player.sila = val;
        else if (id === `${stateKey}-player-zhivot`) d.player.zhivot = val;
        else if (id === `${stateKey}-player-esper`)  d.player.esper = val;
        saveState();
      });
    });
  }

  function _encounterOptions(selectedId) {

    return ROSTER.map(e => `<option value="${e.id}" ${e.id === selectedId ? 'selected' : ''}>${escapeHtml(t(e.nameKey))}</option>`).join('');
  }

  function _numField(label, id, rollId) {

    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <div class="inv-qty-wrap">
          <button class="inv-qty-btn" data-id="${id}" data-delta="-1">−</button>
          <input id="${id}" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric">
          <button class="inv-qty-btn" data-id="${id}" data-delta="1">+</button>
          ${rollId ? `<button id="${rollId}" class="inv-add-btn bsim-roll-btn">${t(prefix + '.btn.roll')}</button>` : ''}
        </div>
      </div>`;
  }

  return { init, render, setVisible };
}
