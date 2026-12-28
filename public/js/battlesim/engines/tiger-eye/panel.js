import { formatDisplayDate } from '../../../core/date-format.js';
import { createState } from '../../books/869/state.js';
import { createCombat } from '../../books/869/combat.js';
import { currentPlaythrough, saveState } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";

export function createTigerPanel(edition) {
  const { RIVALS, SPECIAL2, tigerOptions, tigerResolve } = edition;
  const { stateKey, i18nPrefix: prefix } = edition.definition;
  const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, RIVALS, ROUND1, ROUND2, SPECIAL2, SVG_SKULL, SVG_TROPHY, _appendLog, _checkEnd, _contraCheck, _counterDefenses, _d6, _dN, _dalgrenBlockOnly, _dalgrenR1, _dalgrenR2, _data, _freshEntity, _kill, _lestorR1, _lestorR2, _loseB, _loseE, _magicExchange, _matualR1, _numField, _oppDead, _oppOptions, _pickCounterDefense, _pickOppOption, _pickPlayerOption, _pickRival, _pickSourceOption, _pickSpecial, _playerAttackOptions, _playerDead, _recompute, _recordOutcome, _renderActions, _renderAll, _renderHistory, _renderInputs, _renderLog, _renderStatus, _rival, _rivalName, _rivalNameById, _rivalOptionsHtml, _shieldAbsorb, _shieldField, _shieldLabel, _smajtalR1, _smajtalR2, _startBattle, _statLine, _tejbrunR1, _tindalinR1, _tindalinR2Real, _uantorR1, _uantorR2, close, currentPlaythrough, escapeHtml, getPlayBtnRow, gt, init, open, registerPanelShortcut, render, saveState, setVisible, shortcutLabel, showAlert, t, tigerOptions, tigerResolve });
  const { _data, _appendLog, _recordOutcome } = createState(simulatorContext, stateKey);
  const { _rival, _rivalNameById, _d6, _dN, _shieldAbsorb, _freshEntity, _recompute, _loseE, _loseB, _magicExchange, _kill, _dalgrenR1, _dalgrenR2, _dalgrenBlockOnly, _tindalinR1, _tindalinR2Real, _uantorR1, _uantorR2, _smajtalR1, _smajtalR2, _lestorR1, _lestorR2, _tejbrunR1, _matualR1, _counterDefenses, _contraCheck, _playerAttackOptions, _rivalName, _playerDead, _oppDead, _checkEnd, _startBattle, _oppOptions, _pickOppOption, _pickSpecial, _pickPlayerOption, _pickCounterDefense, _pickRival, _pickSourceOption, _shieldLabel, _statLine } = createCombat(simulatorContext, edition);
  // Tiger’s Eye
  // Each named rival has distinct first-round and later-round attack formulas.
  // Enter current player stats; narrative progression and unsupported gear effects remain manual.


  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // ── Generic shared message helpers ──────────────────────────────────────

  const gt = (key, params) => t(`${prefix}.g.${key}`, params);

  // Entity fields: s,e,m,b,sword,shield,startE,startB,lostE,skillLossExtra.

  // Attack options return {label,run(player,opp)}; player is the reader, opp the rival.

  const ROUND1 = { dalgren: _dalgrenR1, tindalin: _tindalinR1, uantor: _uantorR1, smajtal: _smajtalR1, lestor: _lestorR1, tejbrun: _tejbrunR1, matual: _matualR1 };
  const ROUND2 = { dalgren: _dalgrenR2, tindalin: _tindalinR2Real, uantor: _uantorR2, smajtal: _smajtalR2, lestor: _lestorR2 };

  // ── Player attack menu (shared across all rivals) ───────────────────────

  // ── Simulation state ─────────────────────────────────────────────────────

  // ── Render ───────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d = _data();
    const el = document.getElementById(`${stateKey}-status`);
    if (!d || !el) return;
    if (d.over) {
      if (d.winner === 'player') el.innerHTML = t(prefix + '.status.victory', { trophy: SVG_TROPHY });
      else if (d.winner === 'truce') el.innerHTML = t(prefix + '.status.truce');
      else el.innerHTML = t(prefix + '.status.fallen', { skull: SVG_SKULL });
    } else {
      el.innerHTML = '';
    }
    document.getElementById(`${stateKey}-player-stats`).textContent = _statLine(d.player);
    document.getElementById(`${stateKey}-opp-stats`).textContent = _statLine(d.opp);
    document.getElementById(`${stateKey}-opp-name`).textContent = _rivalName(d);
  }

  function _renderActions() {
    const d = _data();
    const el = document.getElementById(`${stateKey}-actions`);
    if (!d || !el) return;
    if (d.over || !d.started) { el.innerHTML = ''; return; }
    if (d.rulesVersion === 1) {
      if (d.turn === 'manual') { el.textContent = t(prefix + '.source.manual', { section: d.manualSection }); return; }
      const kind = d.pendingDefense ? 'counter' : d.turn === 'player' ? 'player' : 'opp';
      el.innerHTML = `<div class="bsim-turn-label">${t(prefix + '.turn.' + (d.pendingDefense ? 'defend' : d.turn), { name: _rivalName(d) })}</div>` + tigerOptions(d).map((key, i) => `<button class="inv-add-btn bsim-action-primary ${stateKey}-opt" data-kind="${kind}" data-idx="${i}">${escapeHtml(t(prefix + '.' + key))}</button>`).join('');
      return;
    }

    if (d.pendingDefense) {
      const defenses = _counterDefenses(d.player, d.opp);
      el.innerHTML = `<div class="bsim-turn-label">${t(prefix + '.turn.defend')}</div>` +
        defenses.map((o, i) => `<button class="inv-add-btn bsim-action-primary ${stateKey}-opt" data-kind="counter" data-idx="${i}">${escapeHtml(o.label)}</button>`).join('');
      return;
    }

    if (d.turn === 'opp') {
      if (d.phase === 2 && SPECIAL2.includes(d.rivalId)) {
        const labels = d.rivalId === 'tejbrun'
          ? [t(prefix + '.tejbrun.truce'), t(prefix + '.tejbrun.attack')]
          : [t(prefix + '.matual.water'), t(prefix + '.matual.attack'), t(prefix + '.matual.sword')];
        el.innerHTML = `<div class="bsim-turn-label">${t(prefix + '.turn.special', { name: _rivalName(d) })}</div>` +
          labels.map((l, i) => `<button class="inv-add-btn bsim-action-primary ${stateKey}-opt" data-kind="opp" data-idx="${i}">${escapeHtml(l)}</button>`).join('');
        return;
      }
      const opts = _oppOptions(d);
      el.innerHTML = `<div class="bsim-turn-label">${t(prefix + '.turn.opp', { name: _rivalName(d) })}</div>` +
        opts.map((o, i) => `<button class="inv-add-btn bsim-action-primary ${stateKey}-opt" data-kind="opp" data-idx="${i}">${escapeHtml(o.label)}</button>`).join('');
      return;
    }

    const opts = _playerAttackOptions(d.player, d.opp, d.phase === 1);
    el.innerHTML = `<div class="bsim-turn-label">${t(prefix + '.turn.player')}</div>` +
      opts.map((o, i) => `<button class="inv-add-btn bsim-action-primary ${stateKey}-opt" data-kind="player" data-idx="${i}">${escapeHtml(o.label)}</button>`).join('');
  }

  function _renderHistory() {
    const d = _data();
    const sumEl = document.getElementById(`${stateKey}-history-summary`);
    const listEl = document.getElementById(`${stateKey}-history-list`);
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t(prefix + '.history.summary', { n: d.history.length });
    if (!d.history.length) { listEl.innerHTML = `<div class="bsim-history-empty">${t(prefix + '.history.empty')}</div>`; return; }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon = h.outcome === 'win' ? SVG_TROPHY : h.outcome === 'truce' ? '🤝' : SVG_SKULL;
      const result = h.outcome === 'win' ? t(prefix + '.history.won') : h.outcome === 'truce' ? t(prefix + '.history.truced') : t(prefix + '.history.lost');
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

  function _renderInputs() {
    const d = _data();
    if (!d) return;
    document.getElementById(`${stateKey}-rival-pick`).innerHTML = _rivalOptionsHtml(d.rivalId);

    document.getElementById(`${stateKey}-player-s`).value = d.player.s;
    document.getElementById(`${stateKey}-player-e`).value = d.player.startE;
    document.getElementById(`${stateKey}-player-m`).value = d.player.m;
    document.getElementById(`${stateKey}-player-b`).value = d.player.startB;
    document.getElementById(`${stateKey}-player-sword`).value = d.player.sword;
    document.getElementById(`${stateKey}-player-shield`).value = d.player.shield;

    document.getElementById(`${stateKey}-opp-e`).value = d.opp.startE;
    document.getElementById(`${stateKey}-opp-b`).value = d.opp.startB;
    document.getElementById(`${stateKey}-opp-m`).value = d.opp.m;
    document.getElementById(`${stateKey}-opp-s`).value = d.opp.s;
    document.getElementById(`${stateKey}-opp-sword`).value = d.opp.sword;
    document.getElementById(`${stateKey}-opp-shield`).value = d.opp.shield;
    const controls = document.getElementById(`${stateKey}-source-controls`);
    controls.hidden = d.rulesVersion !== 1;
    for (const field of ['magicSpend', 'enduranceSpend', 'skillSpend']) {
      document.getElementById(`${stateKey}-` + field).value = d.options?.[field] ?? 0;
    }

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderActions();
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
              ${_numField(t(prefix + '.ui.strength'), `${stateKey}-player-s`)}
              ${_numField(t(prefix + '.ui.stamina'), `${stateKey}-player-e`)}
              ${_numField(t(prefix + '.ui.magic'), `${stateKey}-player-m`)}
              ${_numField(t(prefix + '.ui.skill'), `${stateKey}-player-b`)}
              ${_numField(t(prefix + '.ui.sword'), `${stateKey}-player-sword`)}
              ${_shieldField(t(prefix + '.ui.shield'), `${stateKey}-player-shield`)}
              <div id="${stateKey}-player-stats" class="bsim-stat-summary"></div>
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title" id="${stateKey}-opp-name">${t(prefix + '.ui.rival')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t(prefix + '.ui.pick')}</span>
                <select id="${stateKey}-rival-pick" class="inv-edit-input"></select>
              </div>
              ${_numField(t(prefix + '.ui.strength'), `${stateKey}-opp-s`)}
              ${_numField(t(prefix + '.ui.stamina'), `${stateKey}-opp-e`)}
              ${_numField(t(prefix + '.ui.magic'), `${stateKey}-opp-m`)}
              ${_numField(t(prefix + '.ui.skill'), `${stateKey}-opp-b`)}
              ${_numField(t(prefix + '.ui.sword'), `${stateKey}-opp-sword`)}
              ${_shieldField(t(prefix + '.ui.shield'), `${stateKey}-opp-shield`)}
              <div id="${stateKey}-opp-stats" class="bsim-stat-summary"></div>
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div id="${stateKey}-source-controls" hidden>
              ${_numField(t(prefix + '.source.magic_spend'), `${stateKey}-magicSpend`)}
              ${_numField(t(prefix + '.source.endurance_spend'), `${stateKey}-enduranceSpend`)}
              ${_numField(t(prefix + '.source.skill_spend'), `${stateKey}-skillSpend`)}
              <p class="bsim-stat-summary">${t(prefix + '.source.note')}</p>
            </div>
            <div id="${stateKey}-actions" class="bsim-action-grid"></div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-start" class="inv-add-btn">${t(prefix + '.btn.start')}</button>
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

    document.getElementById(`${stateKey}-rival-pick`).addEventListener('change', e => _pickRival(e.target.value));
    document.getElementById(`${stateKey}-start`).addEventListener('click', _startBattle);

    overlay.addEventListener('click', e => {
      const optBtn = e.target.closest(`.${stateKey}-opt`);
      if (!optBtn) return;
      const kind = optBtn.dataset.kind;
      const idx = Number(optBtn.dataset.idx);
      if (kind === 'opp') _pickOppOption(idx);
      else if (kind === 'player') _pickPlayerOption(idx);
      else if (kind === 'counter') _pickCounterDefense(idx);
    });

    const fieldMap = {
      [`${stateKey}-magicSpend`]: (d, v) => { d.options.magicSpend = v; },
      [`${stateKey}-enduranceSpend`]: (d, v) => { d.options.enduranceSpend = v; },
      [`${stateKey}-skillSpend`]: (d, v) => { d.options.skillSpend = v; },
      [`${stateKey}-player-s`]: (d, v) => { d.player.s = v; },
      [`${stateKey}-player-e`]: (d, v) => { d.player.e = v; d.player.startE = v; d.player.lostE = 0; },
      [`${stateKey}-player-m`]: (d, v) => { d.player.m = v; },
      [`${stateKey}-player-b`]: (d, v) => { d.player.startB = v; d.player.skillLossExtra = 0; if (d.rulesVersion !== 1) d.player.lostE = 0; _recompute(d.player); },
      [`${stateKey}-player-sword`]: (d, v) => { d.player.sword = v; },
      [`${stateKey}-opp-s`]: (d, v) => { d.opp.s = v; },
      [`${stateKey}-opp-e`]: (d, v) => { d.opp.e = v; d.opp.startE = v; d.opp.lostE = 0; },
      [`${stateKey}-opp-m`]: (d, v) => { d.opp.m = v; },
      [`${stateKey}-opp-b`]: (d, v) => { d.opp.startB = v; d.opp.skillLossExtra = 0; if (d.rulesVersion !== 1) d.opp.lostE = 0; _recompute(d.opp); },
      [`${stateKey}-opp-sword`]: (d, v) => { d.opp.sword = v; },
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
        if (d.rulesVersion === 1 && id.startsWith(`${stateKey}-opp-`)) d.rivalSetup = { ...d.opp, e: d.opp.startE, b: d.opp.startB };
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
        if (d.rulesVersion === 1 && input.id.startsWith(`${stateKey}-opp-`)) d.rivalSetup = { ...d.opp, e: d.opp.startE, b: d.opp.startB };
        saveState();
        _renderStatus();
      });
    });

    document.getElementById(`${stateKey}-player-shield`).addEventListener('change', e => { const d = _data(); if (d) { d.player.shield = e.target.value; saveState(); } });
    document.getElementById(`${stateKey}-opp-shield`).addEventListener('change', e => { const d = _data(); if (d) { d.opp.shield = e.target.value; if (d.rulesVersion === 1 && d.rivalSetup) d.rivalSetup.shield = e.target.value; saveState(); } });
  }

  function _rivalOptionsHtml(selectedId) {

    return RIVALS.map(r => `<option value="${r.id}" ${r.id === selectedId ? 'selected' : ''}>${escapeHtml(t(r.nameKey))}</option>`).join('');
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

  function _shieldField(label, id) {

    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <select id="${id}" class="inv-edit-input">
          <option value="none">${t(prefix + '.shield.none')}</option>
          <option value="magic">${t(prefix + '.shield.magic')}</option>
          <option value="holy">${t(prefix + '.shield.holy')}</option>
        </select>
      </div>`;
  }

  return { init, render, setVisible };
}
