import { formatDisplayDate } from '../../../core/date-format.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { currentBookId, currentPlaythrough, saveState } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";
import { kungFuEnemy, kungFuAction, advanceKungFuAction, kungFuDefeated } from "../kung-fu.js";

export function mountKungFuPanel(edition) {
  const { id, stateKey, i18nPrefix } = edition.definition;
  const { PLAYER_STAT_KEYS } = edition;
  const t = (key, values) => translate(i18nPrefix + '.' + key, values);
  const dom = suffix => stateKey + '-' + suffix;
  const getRun = () => Number(currentBookId) === id ? currentPlaythrough() : null;

  const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, PLAYER_STAT_KEYS, ROSTER: edition.ROSTER, SVG_SKULL, SVG_TROPHY, _appendLog, _applyPassivePenalty, _battleOver, _checkDodge, _data, _defaultPlayerStats, _enemy, _enemyAttackTotal, _enemyDefenseTotal, _enemyName, _enemyOptions, _hasWon, _moveLabelKey, _numField, _pickEnemy, _playerAttackTotal, _playerDefenseTotal, _playerLost, _playerWon, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _renderStatus, _resetBattle, _roll1d6, _runRound, advanceKungFuAction, closePanel, currentPlaythrough: getRun, escapeHtml, getPlayBtnRow, initPanel, kungFuAction, kungFuDefeated, kungFuEnemy, openPanel, registerPanelShortcut, renderPanel, saveState, setPanelVisible, shortcutLabel, showAlert, t });
  const { _data, _appendLog, _battleOver, _recordOutcome } = createState(simulatorContext, stateKey);
  const { _enemy, _defaultPlayerStats, _roll1d6, _enemyName, _hasWon, _playerWon, _playerLost, _playerAttackTotal, _playerDefenseTotal, _enemyAttackTotal, _enemyDefenseTotal, _moveLabelKey, _applyPassivePenalty, _checkDodge, _runRound, _resetBattle, _pickEnemy } = createCombat(simulatorContext);
  // Enter journal stats; opponent-specific patterns select attack/defense actions.
  // Victory/defeat requires two consecutive or three total round wins/losses.
  // Passive defense is once per fight; NPC defense does not use the player's stat-drain effect.

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // Player stat keys (typed in by the reader from their own journal).
  // Labels are i18n keys, resolved via t() at render time.

  // Count wins: true if 2 consecutive wins, or 3 total wins (non-consecutive
  // counts fine since 2 consecutive is already covered separately).

  // NPC defense is aggressive-style, without the player's passive stat-drain effect.

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(dom('status'));
    if (!d || !el) return;
    if (_playerLost(d))      el.innerHTML = t('status.fallen', { skull: SVG_SKULL });
    else if (_playerWon(d))  el.innerHTML = t('status.victory', { trophy: SVG_TROPHY });
    else                     el.innerHTML = '';
    const over = _battleOver(d);
    [dom('atk-leg'), dom('atk-hand'), dom('atk-combined'), dom('def-passive'), dom('def-aggressive')].forEach(id => {
      const btn = document.getElementById(id);
      if (!btn) return;
      let disabled = over;
      if (id === dom('def-passive') && d.playerPassiveUsed) disabled = true;
      btn.disabled = disabled;
    });
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(dom('history-summary'));
    const listEl = document.getElementById(dom('history-list'));
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('history.won') : t('history.lost');
      const date   = formatDisplayDate(h.ts);
      return `<div class="bsim-history-row">
        <span>${icon} ${t('history.you')} ${t('history.vs')} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = document.getElementById(dom('log'));
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    document.getElementById(dom('enemy-pick')).innerHTML = _enemyOptions(d.enemyId);

    PLAYER_STAT_KEYS.forEach(([k]) => {
      const el = document.getElementById(`${stateKey}-player-${k}`);
      if (el) el.value = d.player[k];
    });

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function renderPanel() {
    const overlay = document.getElementById(dom('overlay'));
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { closePanel(); return; }
    _renderAll();
  }

  function openPanel() {
    if (!_data()) {
      showAlert(translate('battlesim.no_active_playthrough'));
      return;
    }
    _renderAll();
    document.getElementById(dom('overlay')).classList.add('active');
  }

  function closePanel() {
    document.getElementById(dom('overlay'))?.classList.remove('active');
  }

  function setPanelVisible(visible) {
    const btn = document.getElementById(dom('btn'));
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closePanel();
  }

  function initPanel() {
    const overlay = document.createElement('div');
    overlay.id        = dom('overlay');
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('ui.title')}</span>
          <button id="${stateKey}-close" class="inv-close-btn" aria-label="${translate('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${t('ui.you')}</div>
              ${PLAYER_STAT_KEYS.map(([k, labelKey]) => _numField(translate(labelKey), `${stateKey}-player-${k}`)).join('')}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('ui.pick')}</span>
                <select id="${stateKey}-enemy-pick" class="inv-edit-input"></select>
              </div>
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div class="inv-modal-ftr bsim-action-grid">
              <button id="${stateKey}-atk-leg"        class="inv-add-btn bsim-action-primary">${t('btn.atk_leg')}</button>
              <button id="${stateKey}-atk-hand"       class="inv-add-btn bsim-action-primary">${t('btn.atk_hand')}</button>
              <button id="${stateKey}-atk-combined"   class="inv-add-btn bsim-action-primary">${t('btn.atk_combined')}</button>
              <button id="${stateKey}-def-passive"    class="inv-add-btn">${t('btn.def_passive')}</button>
              <button id="${stateKey}-def-aggressive" class="inv-add-btn">${t('btn.def_aggressive')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-reset" class="inv-add-btn">${t('btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history" open>
              <summary id="${stateKey}-history-summary">${t('history.summary', { n: 0 })}</summary>
              <div id="${stateKey}-history-list" class="bsim-history-list"></div>
            </details>
            <div id="${stateKey}-log" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = dom('btn');
    btn.innerHTML     = shortcutLabel(translate('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', openPanel);
    document.getElementById(dom('close')).addEventListener('click', closePanel);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closePanel(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== dom('overlay')),
      open:  openPanel,
      close: closePanel,
    });

    document.getElementById(dom('enemy-pick')).addEventListener('change', e => _pickEnemy(e.target.value));
    document.getElementById(dom('atk-leg')).addEventListener('click', () => _runRound({ type: 'attack', move: 'leg' }));
    document.getElementById(dom('atk-hand')).addEventListener('click', () => _runRound({ type: 'attack', move: 'hand' }));
    document.getElementById(dom('atk-combined')).addEventListener('click', () => _runRound({ type: 'attack', move: 'combined' }));
    document.getElementById(dom('def-passive')).addEventListener('click', () => _runRound({ type: 'defend', move: 'passive' }));
    document.getElementById(dom('def-aggressive')).addEventListener('click', () => _runRound({ type: 'defend', move: 'aggressive' }));
    document.getElementById(dom('reset')).addEventListener('click', _resetBattle);

    overlay.querySelectorAll('.inv-qty-btn').forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const d = _data();
        if (!d) return;
        const id    = btnEl.dataset.id;
        const delta = Number(btnEl.dataset.delta);
        const input = document.getElementById(id);
        const val   = Math.max(0, (parseInt(input.value, 10) || 0) + delta);
        input.value = val;
        const key = id.replace(dom('player-'), '');
        if (Object.prototype.hasOwnProperty.call(d.player, key)) d.player[key] = val;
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
        const key = input.id.replace(dom('player-'), '');
        if (Object.prototype.hasOwnProperty.call(d.player, key)) d.player[key] = val;
        saveState();
        _renderStatus();
      });
    });
  }

  function _enemyOptions(selectedId) {

    return edition.ROSTER.map(e => `<option value="${e.id}" ${e.id === selectedId ? 'selected' : ''}>${escapeHtml(e.name)}</option>`).join('');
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
