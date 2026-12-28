import { formatDisplayDate } from '../../../core/date-format.js';
import { createState } from '../../books/881/state.js';
import { createCombat } from '../../books/881/combat.js';
import { currentPlaythrough, saveState } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { resolveCellarDragon } from "../cellar-dragon.js";

export function createCellarPanel(edition) {
  const { stateKey, i18nPrefix: prefix } = edition.definition;
  const { SWORDS, ENCOUNTER_SETTINGS } = edition;
  const simulatorContext = () => ({
    get ROSTER() { return edition.ROSTER; },
    SWORDS, currentPlaythrough, saveState, t, _data, _encounter, _renderAll,
  });
  const { _data, _appendLog, _recordOutcome } = createState(simulatorContext, stateKey);
  const { _roll1d6, _encounter, _sword, _pickSword } = createCombat(simulatorContext);
  // Compare player strength + 1d6 with fixed enemy strength; normal damage is 2, ties cost both 1.
  // Multiple enemies exchange blows in turn; encounter damage/tie overrides are explicit.


  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  function _fight() {
    const d = _data();
    if (!d) return;
    const enc = _encounter(d.encounterId);
    if (!d.pendingFight && d.player.izd <= 0) return;
    const settings = ENCOUNTER_SETTINGS[enc.id];
    const removed = [];
    for (const kind of ['dagger', 'poison']) {
      const selected = Number(document.getElementById(`${stateKey}-${kind}`).value);
      if (settings[kind] && selected >= 0) removed.push(selected);
    }
    if (new Set(removed).size !== removed.length) {
      showAlert(t(prefix + '.ui.distinct')); return;
    }
    const options = {
      encounterSettings: settings,
      swordId: d.swordId, removed,
      potion: document.getElementById(`${stateKey}-potion`).checked,
      magicKnife: enc.special === 'knifeThrow' && document.getElementById(`${stateKey}-knife-magic`).checked,
      target: Number(document.getElementById(`${stateKey}-target`).value),
    };
    const result = resolveCellarDragon(enc, d.player, options, d.pendingFight, _roll1d6);
    if (!d.pendingFight) _appendLog(d, t(prefix + '.log.header', { name: t(enc.nameKey) }));
    for (const event of result.events) {
      const args = event.args;
      _appendLog(d, t(`${prefix}.log.${event.key}`, { ...args, name: args.nameKey ? t(args.nameKey) : '' }));
    }
    d.player.izd = result.finalPlayerIzd;
    if (result.outcome === 'pending') {
      d.pendingFight = result.state;
      _appendLog(d, t(prefix + '.log.paused'));
    } else if (result.outcome === 'win') {
      delete d.pendingFight;
      _appendLog(d, t(prefix + '.log.win_footer', { trophy: SVG_TROPHY }));
      _recordOutcome(d, 'win');
    } else {
      delete d.pendingFight;
      _appendLog(d, t(prefix + '.log.loss_footer', { skull: SVG_SKULL }));
      _recordOutcome(d, 'loss');
    }
    if (result.outcome !== 'pending') {
      document.getElementById(`${stateKey}-potion`).checked = false;
      document.getElementById(`${stateKey}-knife-magic`).checked = false;
      document.getElementById(`${stateKey}-dagger`).value = '-1';
      document.getElementById(`${stateKey}-poison`).value = '-1';
    }
    saveState();
    _renderAll();
  }

  function _pickEncounter(id) {
    const d = _data();
    if (!d || d.pendingFight) return;
    d.encounterId = id;
    document.getElementById(`${stateKey}-potion`).checked = false;
    document.getElementById(`${stateKey}-knife-magic`).checked = false;
    document.getElementById(`${stateKey}-dagger`).value = '-1';
    document.getElementById(`${stateKey}-poison`).value = '-1';
    saveState();
    _renderAll();
  }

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
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t(prefix + '.history.won') : t(prefix + '.history.lost');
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
    document.getElementById(`${stateKey}-sword-pick`).innerHTML = _swordOptions(d.swordId);
    document.getElementById(`${stateKey}-player-sila`).value = d.player.sila;
    document.getElementById(`${stateKey}-player-izd`).value = d.player.izd;
    const enc = _encounter(d.encounterId), pending = !!d.pendingFight;
    const settings = ENCOUNTER_SETTINGS[enc.id];
    for (const kind of ['dagger', 'poison', 'target']) {
      const input = document.getElementById(`${stateKey}-${kind}`), selected = input.value;
      const enemies = d.pendingFight?.enemies || (enc.enemies || []).map((enemy, index) => ({ ...enemy, index, remaining: enemy.izd }));
      const available = enemies.filter(enemy => kind !== 'target' || enemy.remaining > 0);
      const none = kind === 'target' ? '' : `<option value="-1">${t(prefix + '.ui.none')}</option>`;
      input.innerHTML = none + available.map(enemy => `<option value="${enemy.index}">${escapeHtml(t(enemy.nameKey))} (${enemy.index + 1})</option>`).join('');
      if (Array.from(input.options).some(option => option.value === selected)) input.value = selected;
      input.disabled = pending && kind !== 'target';
      document.getElementById(`${stateKey}-${kind}-row`).style.display = (kind === 'target' ? enc.chooseTarget : settings[kind]) ? '' : 'none';
    }
    document.getElementById(`${stateKey}-potion`).disabled = pending;
    document.getElementById(`${stateKey}-knife-magic-row`).style.display = enc.special === 'knifeThrow' ? '' : 'none';
    document.getElementById(`${stateKey}-knife-magic`).disabled = pending;
    for (const id of [`${stateKey}-encounter-pick`, `${stateKey}-sword-pick`, `${stateKey}-player-sila`, `${stateKey}-player-izd`]) {
      document.getElementById(id).disabled = pending;
    }
    document.getElementById(`${stateKey}-overlay`).querySelectorAll('.inv-qty-btn').forEach(button => { button.disabled = pending; });
    const fight = document.getElementById(`${stateKey}-fight`);
    fight.disabled = !pending && d.player.izd <= 0;
    fight.textContent = t(pending ? prefix + '.btn.continue' : prefix + '.btn.fight');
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
              ${_numField(t(prefix + '.ui.sila'), `${stateKey}-player-sila`)}
              ${_numField(t(prefix + '.ui.izd'), `${stateKey}-player-izd`)}
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t(prefix + '.ui.sword')}</span>
                <select id="${stateKey}-sword-pick" class="inv-edit-input"></select>
              </div>
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t(prefix + '.ui.encounter')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t(prefix + '.ui.pick')}</span>
                <select id="${stateKey}-encounter-pick" class="inv-edit-input"></select>
              </div>
              <div id="${stateKey}-potion-row" class="inv-edit-row">
                <label><input id="${stateKey}-potion" type="checkbox"> ${t(prefix + '.ui.potion')}</label>
              </div>
              <div id="${stateKey}-knife-magic-row" class="inv-edit-row">
                <label><input id="${stateKey}-knife-magic" type="checkbox"> ${t(prefix + '.ui.magic_knife')}</label>
              </div>
              <div id="${stateKey}-dagger-row" class="inv-edit-row">
                <label class="inv-edit-label bsim-stat-label" for="${stateKey}-dagger">${t(prefix + '.ui.dagger')}</label>
                <select id="${stateKey}-dagger" class="inv-edit-input"></select>
              </div>
              <div id="${stateKey}-poison-row" class="inv-edit-row">
                <label class="inv-edit-label bsim-stat-label" for="${stateKey}-poison">${t(prefix + '.ui.poison')}</label>
                <select id="${stateKey}-poison" class="inv-edit-input"></select>
              </div>
              <div id="${stateKey}-target-row" class="inv-edit-row">
                <label class="inv-edit-label bsim-stat-label" for="${stateKey}-target">${t(prefix + '.ui.target')}</label>
                <select id="${stateKey}-target" class="inv-edit-input"></select>
              </div>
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
    document.getElementById(`${stateKey}-sword-pick`).addEventListener('change', e => _pickSword(e.target.value));
    document.getElementById(`${stateKey}-fight`).addEventListener('click', _fight);

    overlay.querySelectorAll('.inv-qty-btn').forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const d = _data();
        if (!d || d.pendingFight) return;
        const id    = btnEl.dataset.id;
        const delta = Number(btnEl.dataset.delta);
        const input = document.getElementById(id);
        const val   = Math.min(id === `${stateKey}-player-izd` ? 30 : Infinity, Math.max(0, (parseInt(input.value, 10) || 0) + delta));
        input.value = val;
        if (id === `${stateKey}-player-sila`) d.player.sila = val;
        else if (id === `${stateKey}-player-izd`) d.player.izd = val;
        saveState();
        _renderInputs();
      });
    });

    overlay.querySelectorAll('.inv-qty-input').forEach(input => {
      input.addEventListener('change', () => {
        const d = _data();
        if (!d || d.pendingFight) return;
        const val = Math.min(input.id === `${stateKey}-player-izd` ? 30 : Infinity, Math.max(0, parseInt(input.value, 10) || 0));
        input.value = val;
        const id = input.id;
        if (id === `${stateKey}-player-sila`) d.player.sila = val;
        else if (id === `${stateKey}-player-izd`) d.player.izd = val;
        saveState();
        _renderInputs();
      });
    });
  }

  function _encounterOptions(selectedId) {

    return edition.ROSTER.map(e => `<option value="${e.id}" ${e.id === selectedId ? 'selected' : ''}>${escapeHtml(t(e.nameKey))}</option>`).join('');
  }

  function _swordOptions(selectedId) {

    return SWORDS.map(s => `<option value="${s.id}" ${s.id === selectedId ? 'selected' : ''}>${escapeHtml(t(s.nameKey))}</option>`).join('');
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
