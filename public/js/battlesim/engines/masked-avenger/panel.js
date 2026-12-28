import { formatDisplayDate } from '../../../core/date-format.js';
import { createState } from '../../books/882/state.js';
import { createCombat } from '../../books/882/combat.js';
import { currentPlaythrough, saveState } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { startZorroFight, advanceZorroFight } from "../zorro.js";

export function createZorroPanel(edition) {
  const { stateKey, i18nPrefix: prefix } = edition.definition;
  const { PLAYER_DEFAULTS, ENCOUNTER_SETTINGS } = edition;
  const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, PLAYER_DEFAULTS, get ROSTER() { return edition.ROSTER; }, SVG_SKULL, SVG_TROPHY, _appendLog, _data, _encounter, _encounterOptions, _fight, _numField, _pickEncounter, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _roll1d6, advanceZorroFight, close, currentPlaythrough, escapeHtml, getPlayBtnRow, init, open, registerPanelShortcut, render, saveState, setVisible, shortcutLabel, showAlert, startZorroFight, t });
  const { _data, _appendLog, _recordOutcome } = createState(simulatorContext, stateKey);
  const { _roll1d6, _encounter } = createCombat(simulatorContext);
  // Separate hand-to-hand, group sword, and formal duel modes.
  // Group exchanges reuse the winning roll for damage; duels use hit series and Trick interruptions.
  // Pistol quick-draw and narrative checks are outside the model.

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  function _fight(interrupt = false) {
    const d = _data();
    if (!d) return;
    const enc = _encounter(d.encounterId);
    const player = { ...PLAYER_DEFAULTS, ...d.player };
    if (!d.pendingFight && player.zhivot <= 0) return;
    if (!d.pendingFight && enc.type === 'duel' && ['pronizvasht', 'sechasht', 'blok', 'fint', 'trikove'].some(key => player[key] < 1)) {
      showAlert(t(prefix + '.ui.training_required'));
      return;
    }
    if (!d.pendingFight) {
      d.pendingFight = startZorroFight(player, enc, Number(document.getElementById(`${stateKey}-removed`).value), Number(document.getElementById(`${stateKey}-prior-damage`).value), ENCOUNTER_SETTINGS[enc.id]);
      _appendLog(d, t(prefix + '.log.header', { name: t(enc.nameKey) }));
    }
    const result = advanceZorroFight(d.pendingFight, _roll1d6, interrupt);
    for (const event of result.events) {
      const name = t(event.name);
      _appendLog(d, t(`${prefix}.log.${event.kind}`, {
        ...event, name, who: event.player ? t(prefix + '.ui.you') : name,
        attacker: event.player ? t(prefix + '.ui.you') : name,
        defender: event.player ? name : t(prefix + '.ui.you'),
      }));
    }
    d.player = { ...player, zhivot: result.state.playerLife };
    d.pendingFight = result.state.outcome ? null : result.state;
    if (result.state.outcome) {
      document.getElementById(`${stateKey}-removed`).value = 0;
      document.getElementById(`${stateKey}-prior-damage`).value = 0;
    }
    if (result.state.outcome === 'win') {
      _appendLog(d, t(prefix + '.log.win_footer', { trophy: SVG_TROPHY }));
      _recordOutcome(d, 'win');
    } else if (result.state.outcome === 'loss') {
      _appendLog(d, t(prefix + '.log.loss_footer', { skull: SVG_SKULL }));
      _recordOutcome(d, 'loss');
    } else if (result.state.outcome === 'retreat') {
      _appendLog(d, t(prefix + '.log.retreat'));
      _recordOutcome(d, 'retreat');
    } else _appendLog(d, t(prefix + '.log.pending'));
    saveState();
    _renderAll();
  }

  function _pickEncounter(id) {
    const d = _data();
    if (!d || d.pendingFight) return;
    d.encounterId = id;
    document.getElementById(`${stateKey}-removed`).value = 0;
    document.getElementById(`${stateKey}-prior-damage`).value = 0;
    saveState();
    _renderAll();
  }

  // ── Render ───────────────────────────────────────────────────────────────

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(`${stateKey}-history-summary`);
    const listEl = document.getElementById(`${stateKey}-history-list`);
    if (!d || !sumEl || !listEl) return;
    const history = d.history || [];
    sumEl.textContent = t(prefix + '.history.summary', { n: history.length });
    if (!history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t(prefix + '.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : h.outcome === 'retreat' ? '' : SVG_SKULL;
      const result = t(h.outcome === 'win' ? prefix + '.history.won' : h.outcome === 'retreat' ? prefix + '.history.retreat' : prefix + '.history.lost');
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
    el.innerHTML = (d.log || []).slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;
    document.getElementById(`${stateKey}-encounter-pick`).innerHTML = _encounterOptions(d.encounterId);
    ['sila', 'barzina', 'srachnost', 'izdr', 'strast', 'zhivot', 'rb', 'fehtovka', 'pronizvasht', 'sechasht', 'blok', 'fint', 'trikove'].forEach(k => {
      const el = document.getElementById(`${stateKey}-player-${k}`);
      if (el) el.value = d.player?.[k] ?? PLAYER_DEFAULTS[k];
    });
    const enc = _encounter(d.encounterId);
    const overlay = document.getElementById(`${stateKey}-overlay`);
    overlay.querySelectorAll(`.inv-qty-btn, .inv-qty-input, #${stateKey}-encounter-pick, #${stateKey}-prior-damage`).forEach(el => { el.disabled = Boolean(d.pendingFight); });
    const removed = document.getElementById(`${stateKey}-removed`);
    removed.closest('.inv-edit-row').hidden = !ENCOUNTER_SETTINGS[enc.id].removed;
    document.getElementById(`${stateKey}-prior-damage`).closest('.inv-edit-row').hidden = !ENCOUNTER_SETTINGS[enc.id].priorDamage;
    const interrupt = document.getElementById(`${stateKey}-interrupt`);
    interrupt.hidden = !(d.pendingFight?.type === 'duel' && d.pendingFight.turn === false && d.pendingFight.playerInterrupts > 0);
    interrupt.textContent = t(prefix + '.btn.interrupt', { n: d.pendingFight?.playerInterrupts || 0 });
    const fight = document.getElementById(`${stateKey}-fight`);
    fight.disabled = !d.pendingFight && (d.player?.zhivot ?? PLAYER_DEFAULTS.zhivot) <= 0;
    fight.textContent = t(d.pendingFight ? prefix + '.btn.continue' : prefix + '.btn.fight');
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
    const priorDamageOptions = Object.values(ENCOUNTER_SETTINGS).find(settings => settings.priorDamageOptions)?.priorDamageOptions ?? [];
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
              ${_numField(t(prefix + '.ui.zhivot'), `${stateKey}-player-zhivot`)}
              ${_numField(t(prefix + '.ui.sila'), `${stateKey}-player-sila`)}
              ${_numField(t(prefix + '.ui.barzina'), `${stateKey}-player-barzina`)}
              ${_numField(t(prefix + '.ui.srachnost'), `${stateKey}-player-srachnost`)}
              ${_numField(t(prefix + '.ui.izdr'), `${stateKey}-player-izdr`)}
              ${_numField(t(prefix + '.ui.strast'), `${stateKey}-player-strast`)}
              ${_numField(t(prefix + '.ui.rb'), `${stateKey}-player-rb`)}
              ${_numField(t(prefix + '.ui.fehtovka'), `${stateKey}-player-fehtovka`)}
              ${_numField(t(prefix + '.ui.pronizvasht'), `${stateKey}-player-pronizvasht`)}
              ${_numField(t(prefix + '.ui.sechasht'), `${stateKey}-player-sechasht`)}
              ${_numField(t(prefix + '.ui.blok'), `${stateKey}-player-blok`)}
              ${_numField(t(prefix + '.ui.fint'), `${stateKey}-player-fint`)}
              ${_numField(t(prefix + '.ui.trikove'), `${stateKey}-player-trikove`)}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t(prefix + '.ui.encounter')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t(prefix + '.ui.pick')}</span>
                <select id="${stateKey}-encounter-pick" class="inv-edit-input"></select>
              </div>
              ${_numField(t(prefix + '.ui.removed'), `${stateKey}-removed`)}
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t(prefix + '.ui.prior_damage')}</span>
                <select id="${stateKey}-prior-damage" class="inv-edit-input">
                  ${priorDamageOptions.map(option => `<option value="${escapeHtml(option.value)}">${escapeHtml(t(prefix + '.ui.' + option.key))}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="inv-modal-ftr bsim-action-grid">
              <button id="${stateKey}-fight" class="inv-add-btn bsim-action-primary">${t(prefix + '.btn.fight')}</button>
              <button id="${stateKey}-interrupt" class="inv-add-btn" hidden>${t(prefix + '.btn.interrupt', { n: 0 })}</button>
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
    document.getElementById(`${stateKey}-fight`).addEventListener('click', () => _fight());
    document.getElementById(`${stateKey}-interrupt`).addEventListener('click', () => _fight(true));
    document.getElementById(`${stateKey}-removed`).value = 0;

    const statKeys = ['sila', 'barzina', 'srachnost', 'izdr', 'strast', 'zhivot', 'rb', 'fehtovka', 'pronizvasht', 'sechasht', 'blok', 'fint', 'trikove'];
    overlay.querySelectorAll('.inv-qty-btn').forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const d = _data();
        if (!d || d.pendingFight) return;
        const id    = btnEl.dataset.id;
        const delta = Number(btnEl.dataset.delta);
        const input = document.getElementById(id);
        const maximum = id.endsWith('-zhivot') ? 50 : id.endsWith('-removed') ? Math.max(0, (_encounter(d.encounterId).enemies?.length || 1) - 1) : 5;
        const val   = Math.min(maximum, Math.max(0, (parseInt(input.value, 10) || 0) + delta));
        input.value = val;
        const key = statKeys.find(k => id === `${stateKey}-player-${k}`);
        if (key) { d.player ||= { ...PLAYER_DEFAULTS }; d.player[key] = val; }
        saveState();
      });
    });

    overlay.querySelectorAll('.inv-qty-input').forEach(input => {
      input.addEventListener('change', () => {
        const d = _data();
        if (!d || d.pendingFight) return;
        const maximum = input.id.endsWith('-zhivot') ? 50 : input.id.endsWith('-removed') ? Math.max(0, (_encounter(d.encounterId).enemies?.length || 1) - 1) : 5;
        const val = Math.min(maximum, Math.max(0, parseInt(input.value, 10) || 0));
        input.value = val;
        const key = statKeys.find(k => input.id === `${stateKey}-player-${k}`);
        if (key) { d.player ||= { ...PLAYER_DEFAULTS }; d.player[key] = val; }
        saveState();
      });
    });
  }

  function _encounterOptions(selectedId) {

    return edition.ROSTER.map(e => `<option value="${e.id}" ${e.id === selectedId ? 'selected' : ''}>${escapeHtml(t(e.nameKey))}</option>`).join('');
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
