// Optional dice bouts only. Tournament choices and scoring stay in the reader.
import { formatDisplayDate } from '../../../core/date-format.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

export function createSwordPanel({ id, stateKey, i18nPrefix, language }) {
  const tr = (key, values) => t(i18nPrefix + '.' + key, values);
  const dom = suffix => stateKey + '-' + suffix;
  const skill = language === 'bg' ? 'Умение' : 'Skill';
  const life = language === 'bg' ? 'ЖТ' : 'Life';
  const context = () => ({currentPlaythrough, saveState, escapeHtml, t:tr, SVG_SKULL, SVG_TROPHY,
    _appendLog, _data, _notReady, _recordOutcome, _enemyName, _enemyNameSafe, _renderAll, _roll1d6});
  const { _data, _appendLog, _notReady, _recordOutcome } = createState(context, stateKey);
  const { _roll1d6, _enemyName, _enemyNameSafe, _runRound, _resetBattle } = createCombat(context);

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(dom('status'));
    if (!d || !el) return;
    const notReady = _notReady(d);
    if (notReady) el.innerHTML = tr('status.not_ready');
    else if (d.player.life <= 0) el.innerHTML = tr('status.fallen', { skull: SVG_SKULL });
    else if (d.enemy.life <= 0) el.innerHTML = tr('status.victory', { trophy: SVG_TROPHY });
    else el.innerHTML = '';
    const over = notReady || d.player.life <= 0 || d.enemy.life <= 0;
    document.getElementById(dom('round')).disabled = over;
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(dom('history-summary'));
    const listEl = document.getElementById(dom('history-list'));
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = tr('history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${tr('history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? tr('history.won') : tr('history.lost');
      const date   = formatDisplayDate(h.ts);
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${h.playerLife}/${h.playerLifeMax} · ${date}</span>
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

    document.getElementById(dom('player-life')).value      = Math.min(d.player.life, d.player.lifeInitial);
    document.getElementById(dom('player-lifemax')).value   = d.player.lifeInitial;
    document.getElementById(dom('player-skilldelta')).value = d.player.skillDelta;

    document.getElementById(dom('enemy-pick')).value    = d.enemy.name;
    document.getElementById(dom('enemy-life')).value    = Math.min(d.enemy.life, d.enemy.lifeMax);
    document.getElementById(dom('enemy-lifemax')).value = d.enemy.lifeMax;

    const locked = d.roundsThisBattle > 0 && d.player.life > 0 && d.enemy.life > 0;
    for (const control of document.querySelectorAll(`#${stateKey}-overlay .bsim-side :is(input, button)`)) {
      control.disabled = locked;
    }
    if (locked) document.getElementById(dom('enemy-pick-dropdown')).classList.remove('open');
    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function render() {
    const overlay = document.getElementById(dom('overlay'));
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
    document.getElementById(dom('overlay')).classList.add('active');
  }

  function close() {
    document.getElementById(dom('overlay'))?.classList.remove('active');
  }

  function setVisible(visible) {
    const btn = document.getElementById(dom('btn'));
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) close();
  }

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${id}/enemies`);
      _enemyList = res.ok ? await res.json() : [];
    } catch (_) {
      return [];
    }
    return _enemyList;
  }

  function _setupEnemyAutocomplete(inputId, dropdownId, onSelect) {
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
      if (input.disabled) return closeDropdown();
      const list = _enemyList || [];
      const ql = q.trim().toLowerCase();
      matches = ql ? list.filter(e => e.name.toLowerCase().includes(ql)) : list;
      if (!matches.length) { closeDropdown(); return; }
      dropdown.innerHTML = matches.map((e, i) =>
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${skill}:${e.attack > 0 ? '+' + e.attack : e.attack} ${life}:${e.hp ?? '?'}</span></li>`
      ).join('');
      activeIdx = -1;
      dropdown.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }

    function select(enemy) {
      if (!enemy || input.disabled) return;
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

  function init() {
    if (document.getElementById(dom('overlay'))) return;
    const overlay = document.createElement('div');
    overlay.id        = dom('overlay');
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${tr('ui.title')}</span>
          <button id="${stateKey}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${tr('ui.you')}</div>
              ${_numField(tr('ui.life'), dom('player-life'))}
              ${_numField(tr('ui.life_initial'), dom('player-lifemax'))}
              ${_numField(tr('ui.skill_delta'), dom('player-skilldelta'))}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${tr('ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${tr('ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                  <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(tr('ui.life'), dom('enemy-life'))}
              ${_numField(tr('ui.life_max'), dom('enemy-lifemax'))}
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${tr('btn.round')}</button>
              <button id="${stateKey}-reset" class="inv-add-btn">${tr('btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history">
              <summary id="${stateKey}-history-summary">${tr('history.summary', { n: 0 })}</summary>
              <div id="${stateKey}-history-list" class="bsim-history-list"></div>
            </details>
            <div id="${stateKey}-log" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = dom('btn');
    btn.innerHTML     = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', open);
    document.getElementById(dom('close')).addEventListener('click', close);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) close(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== dom('overlay')),
      open:  open,
      close: close,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) close();
    });

    document.getElementById(dom('round')).addEventListener('click', _runRound);
    document.getElementById(dom('reset')).addEventListener('click', _resetBattle);

    document.getElementById(dom('enemy-pick')).addEventListener('input', e => {
      const d = _data();
      if (!d || e.target.disabled) return;
      d.enemy.name = e.target.value;
      saveState();
    });

    const FIELD_MAP = {
      [dom('player-life')]:       ['player', 'life'],
      [dom('player-lifemax')]:    ['player', 'lifeInitial'],
      [dom('player-skilldelta')]: ['player', 'skillDelta'],
      [dom('enemy-life')]:        ['enemy', 'life'],
      [dom('enemy-lifemax')]:     ['enemy', 'lifeMax'],
    };
    const NEGATIVE_ALLOWED = new Set([dom('player-skilldelta')]);
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map || document.getElementById(id).disabled) return;
      val = NEGATIVE_ALLOWED.has(id) ? Number(val) : Math.max(0, val);
      if (id === dom('player-life')) val = Math.min(val, d.player.lifeInitial);
      if (id === dom('enemy-life')) val = Math.min(val, d.enemy.lifeMax);
      d[map[0]][map[1]] = val;
      if (id === dom('player-lifemax')) d.player.life = Math.min(d.player.life, val);
      if (id === dom('enemy-lifemax')) d.enemy.life = Math.min(d.enemy.life, val);
      saveState();
      _renderInputs();
    }
    overlay.querySelectorAll(`.inv-qty-input[id^="${stateKey}-"]`).forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      const allowNegative = NEGATIVE_ALLOWED.has(input.id);
      input.addEventListener('input', () => {
        const raw = String(input.value).replace(allowNegative ? /[^0-9-]/g : /[^0-9]/g, '');
        if (raw !== input.value) input.value = raw;
        _applyField(input.id, Number(raw) || 0);
      });
    });
    overlay.querySelectorAll(`.inv-qty-btn[data-id^="${stateKey}-"]`).forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const input = document.getElementById(btnEl.dataset.id);
        if (!input || !FIELD_MAP[btnEl.dataset.id]) return;
        const allowNegative = NEGATIVE_ALLOWED.has(btnEl.dataset.id);
        const next = (allowNegative ? Math.max(-99, Number(input.value) || 0) : Math.max(0, Number(input.value) || 0)) + Number(btnEl.dataset.delta);
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete(dom('enemy-pick'), dom('enemy-pick-dropdown'), enemy => {
      const d = _data();
      if (!d) return;
      d.enemy.name = enemy.name;
      if (enemy.attack != null) d.player.skillDelta = enemy.attack;
      if (enemy.hp != null)     { d.enemy.life = enemy.hp; d.enemy.lifeMax = enemy.hp; }
      d.roundsThisBattle = 0;
      saveState();
      _renderAll();
    });
  }

  function _numField(label, id) {

    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <div class="inv-qty-wrap">
          <button class="inv-qty-btn" data-id="${id}" data-delta="-1">−</button>
          <input id="${id}" class="inv-edit-input inv-qty-input" type="text" inputmode="${id.endsWith('-skilldelta') ? 'text' : 'numeric'}">
          <button class="inv-qty-btn" data-id="${id}" data-delta="1">+</button>
        </div>
      </div>`;
  }

  return { init, render, setVisible };
}
