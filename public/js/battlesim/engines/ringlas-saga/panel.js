import { formatDisplayDate } from '../../../core/date-format.js';
import { createState } from '../../books/871/state.js';
import { createCombat } from '../../books/871/combat.js';
import { currentPlaythrough, saveState } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { startRinglasFight as startFight, resumeRinglasFight as resumeFight, ringlasRound as playRound } from "../ringlas-saga.js";

export function createRinglasPanel(edition) {
  const { stateKey, i18nPrefix: prefix } = edition.definition;
  const { ROSTER } = edition;
  const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, ROSTER, SVG_SKULL, SVG_TROPHY, _appendLog, _battleOver, _checkEnd, _d2, _d6, _data, _enemyDead, _enemyName, _enemyOptionsHtml, _numField, _pickEnemy, _playerDead, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _renderStatus, _rival, _rivalNameById, _round, _startBattle, close, currentPlaythrough, escapeHtml, getPlayBtnRow, init, open, registerPanelShortcut, render, resumeRinglasFight, ringlasRound, saveState, setVisible, shortcutLabel, showAlert, startRinglasFight, t });
  const { _data, _appendLog, _battleOver, _recordOutcome } = createState(simulatorContext, stateKey);
  const { _rival, _rivalNameById, _d6, _d2, _enemyName, _playerDead, _enemyDead, _checkEnd, _round, _startBattle, _pickEnemy } = createCombat(simulatorContext, prefix);
  // Player 2d6 > enemy target hits; enemy 2d6 < player target (6) hits; each costs 1 stamina.
  // Multi-enemy bonuses persist after the encounter; horse attacks resolve separately.


  // Resolve current database rules without rewriting existing saved fights.
  const startRinglasFight = (data, setup) => startFight(data, setup, _rival(data.enemyId), _rival('armoredknight').companion);
  const resumeRinglasFight = data => resumeFight(data, _rival(data.enemyId));
  const ringlasRound = (data, roll) => playRound(data, roll, _rival(data.enemyId));

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // ── Render ───────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d = _data();
    const el = document.getElementById(`${stateKey}-status`);
    if (!d || !el) return;
    if (d.over) {
      if (d.winner === 'player') el.innerHTML = t(prefix + '.status.victory', { trophy: SVG_TROPHY });
      else el.innerHTML = t(prefix + '.status.fallen', { skull: SVG_SKULL });
    } else {
      el.textContent = d.rulesVersion === 1 && d.pausedSection ? t(prefix + '.status.paused', { section: d.pausedSection }) : '';
    }
    document.getElementById(`${stateKey}-round`).disabled = d.over || !d.started || d.rulesVersion === 1 && !!d.pausedSection;
    document.getElementById(`${stateKey}-start`).disabled = _playerDead(d);
    document.getElementById(`${stateKey}-resume`).hidden = !(d.rulesVersion === 1 && _rival(d.enemyId).pause?.resumable && d.pausedSection === _rival(d.enemyId).pause.section && !_playerDead(d));
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;
    document.getElementById(`${stateKey}-enemy-pick`).innerHTML = _enemyOptionsHtml(d.enemyId);
    document.getElementById(`${stateKey}-player-stamina`).value = d.playerStamina;
    document.getElementById(`${stateKey}-player-target`).value = d.playerTarget;
    document.getElementById(`${stateKey}-player-bonus`).value = d.playerBonus;
    document.getElementById(`${stateKey}-enemy-target`).value = d.enemyTarget;
    document.getElementById(`${stateKey}-enemy-stamina`).value = d.enemyStamina;
    document.getElementById(`${stateKey}-enemy-penalty`).value = d.enemyPenalty;
    document.getElementById(`${stateKey}-multi-cb`).checked = !!d.multi;
    document.getElementById(`${stateKey}-companion-settings`).hidden = !_rival(d.enemyId).companion;
    document.getElementById(`${stateKey}-ally-cb`).checked = !!d.allyEnabled;
    document.getElementById(`${stateKey}-ally-stamina`).value = d.allyStamina ?? _rival('armoredknight').companion.stamina;
    document.getElementById(`${stateKey}-ally-target`).value = d.allyTarget ?? _rival('armoredknight').companion.target;
    document.getElementById(`${stateKey}-drunk-cb`).checked = !!d.drunk;
    document.getElementById(`${stateKey}-simaut-settings`).hidden = !_rival(d.enemyId).playerBonus;
    document.getElementById(`${stateKey}-simaut-cb`).checked = d.simautBonus !== false;
    _renderStatus();
  }

  function _renderHistory() {
    const d = _data();
    const sumEl = document.getElementById(`${stateKey}-history-summary`);
    const listEl = document.getElementById(`${stateKey}-history-list`);
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t(prefix + '.history.summary', { n: d.history.length });
    if (!d.history.length) { listEl.innerHTML = `<div class="bsim-history-empty">${t(prefix + '.history.empty')}</div>`; return; }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t(prefix + '.history.won') : t(prefix + '.history.lost');
      const date = formatDisplayDate(h.ts);
      const enemyName = _rivalNameById(h.enemyId);
      return `<div class="bsim-history-row"><span>${icon} ${t(prefix + '.history.you')} ${t(prefix + '.history.vs')} ${escapeHtml(enemyName)} - ${result}</span><span class="bsim-history-meta">${date}</span></div>`;
    }).join('');
  }

  function _renderLog() {
    const d = _data();
    const el = document.getElementById(`${stateKey}-log`);
    if (!el || !d) return;
    el.innerHTML = d.log.filter(Boolean).slice().reverse().join('<br>');
  }

  function _renderAll() { _renderInputs(); _renderLog(); _renderHistory(); }

  function render() {
    const overlay = document.getElementById(`${stateKey}-overlay`);
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { close(); return; }
    _renderAll();
  }

  function open() {
    if (!_data()) { showAlert(t('battlesim.no_active_playthrough')); return; }
    _renderAll();
    document.getElementById(`${stateKey}-overlay`).classList.add('active');
  }

  function close() { document.getElementById(`${stateKey}-overlay`)?.classList.remove('active'); }

  function setVisible(visible) {
    const btn = document.getElementById(`${stateKey}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) close();
  }

  // ── Init ─────────────────────────────────────────────────────────────────

  function init() {
    const overlay = document.createElement('div');
    overlay.id = `${stateKey}-overlay`;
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
              ${_numField(t(prefix + '.ui.stamina'), `${stateKey}-player-stamina`)}
              ${_numField(t(prefix + '.ui.target'), `${stateKey}-player-target`)}
              ${_numField(t(prefix + '.ui.bonus'), `${stateKey}-player-bonus`)}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t(prefix + '.ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t(prefix + '.ui.pick')}</span>
                <select id="${stateKey}-enemy-pick" class="inv-edit-input"></select>
              </div>
              ${_numField(t(prefix + '.ui.target'), `${stateKey}-enemy-target`)}
              ${_numField(t(prefix + '.ui.stamina'), `${stateKey}-enemy-stamina`)}
              ${_numField(t(prefix + '.ui.penalty'), `${stateKey}-enemy-penalty`)}
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t(prefix + '.ui.multi')}</span>
                <input id="${stateKey}-multi-cb" type="checkbox">
              </div>
            </div>
            <div id="${stateKey}-companion-settings" class="bsim-side" hidden>
              <div class="bsim-side-title">${t(prefix + '.ui.next_fight')}</div>
              <label class="inv-edit-row"><span class="inv-edit-label">${t(prefix + '.ui.ally')}</span><input id="${stateKey}-ally-cb" type="checkbox"></label>
              ${_numField(t(prefix + '.ui.ally_stamina'), `${stateKey}-ally-stamina`)}
              ${_numField(t(prefix + '.ui.ally_target'), `${stateKey}-ally-target`)}
              <label class="inv-edit-row"><span class="inv-edit-label">${t(prefix + '.ui.drunk')}</span><input id="${stateKey}-drunk-cb" type="checkbox"></label>
            </div>
            <div id="${stateKey}-simaut-settings" class="bsim-side" hidden>
              <label class="inv-edit-row"><span class="inv-edit-label">${t(prefix + '.ui.simaut_bonus')}</span><input id="${stateKey}-simaut-cb" type="checkbox"></label>
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div class="inv-modal-ftr bsim-action-grid">
              <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${t(prefix + '.btn.round')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-start" class="inv-add-btn">${t(prefix + '.btn.start')}</button>
              <button id="${stateKey}-resume" class="inv-add-btn" hidden>${t(prefix + '.btn.resume')}</button>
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
    btn.id = `${stateKey}-btn`;
    btn.innerHTML = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', open);
    document.getElementById(`${stateKey}-close`).addEventListener('click', close);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) close(); });
    registerPanelShortcut('KeyS', {
      getButton: () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${stateKey}-overlay`),
      open: open,
      close: close,
    });

    document.getElementById(`${stateKey}-enemy-pick`).addEventListener('change', e => _pickEnemy(e.target.value));
    document.getElementById(`${stateKey}-start`).addEventListener('click', _startBattle);
    document.getElementById(`${stateKey}-round`).addEventListener('click', _round);
    document.getElementById(`${stateKey}-resume`).addEventListener('click', () => {
      const d = _data();
      if (d && resumeRinglasFight(d)) { saveState(); _renderAll(); }
    });
    const rememberSetup = d => { d.enemySetup = { target: d.enemyTarget, stamina: d.enemyStamina, multi: d.multi }; };
    document.getElementById(`${stateKey}-multi-cb`).addEventListener('change', e => { const d = _data(); if (d) { d.multi = !!e.target.checked; rememberSetup(d); saveState(); } });
    for (const [id, key] of [[`${stateKey}-ally-cb`, 'allyEnabled'], [`${stateKey}-drunk-cb`, 'drunk'], [`${stateKey}-simaut-cb`, 'simautBonus']]) {
      document.getElementById(id).addEventListener('change', e => { const d = _data(); if (d) { d[key] = e.target.checked; saveState(); } });
    }

    const fieldMap = {
      [`${stateKey}-player-stamina`]: (d, v) => { d.playerStamina = v; },
      [`${stateKey}-player-target`]: (d, v) => { d.playerTarget = v; },
      [`${stateKey}-player-bonus`]: (d, v) => { d.playerBonus = v; },
      [`${stateKey}-enemy-target`]: (d, v) => { d.enemyTarget = v; rememberSetup(d); },
      [`${stateKey}-enemy-stamina`]: (d, v) => { d.enemyStamina = v; rememberSetup(d); },
      [`${stateKey}-enemy-penalty`]: (d, v) => { d.enemyPenalty = v; },
      [`${stateKey}-ally-stamina`]: (d, v) => { d.allyStamina = v; },
      [`${stateKey}-ally-target`]: (d, v) => { d.allyTarget = v; },
    };

    overlay.querySelectorAll('.inv-qty-btn').forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const d = _data();
        if (!d) return;
        const id = btnEl.dataset.id;
        const delta = Number(btnEl.dataset.delta);
        const input = document.getElementById(id);
        const val = Math.max(0, (parseInt(input.value, 10) || 0) + delta);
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
        const val = Math.max(0, parseInt(input.value, 10) || 0);
        input.value = val;
        if (fieldMap[input.id]) fieldMap[input.id](d, val);
        saveState();
        _renderStatus();
      });
    });
  }

  function _enemyOptionsHtml(selectedId) {

    return ROSTER.map(r => `<option value="${r.id}" ${r.id === selectedId ? 'selected' : ''}>${escapeHtml(t(r.nameKey))}</option>`).join('');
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
