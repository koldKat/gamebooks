import { formatDisplayDate } from '../../../core/date-format.js';
import { createState } from './state.js';
import { createCombat, selectOpponent } from './combat.js';
import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

// Episode 50 resolves standalone bouts. Story-specific sequences stay in the reader.
export function createArenaThreePanel({ id, stateKey, i18nPrefix }, getEncounterRules) {
  const elementId = suffix => `${stateKey}-${suffix}`;
  function t(key, vars) {
    return translate(key === 'btn.close' || key.startsWith('battlesim.') ? key : `${i18nPrefix}.${key}`, vars);
  }
  const simulatorContext = () => ({
    SVG_SKULL, SVG_TROPHY, _appendLog, _checkBattleEnd, _data, _enemyName, _enemyNameSafe,
    _firstBloodLimit, _playerAtaka, _playerZashtita, _ready, _recordOutcome, _renderAll,
    _roll, currentPlaythrough, escapeHtml, saveState, t,
  });
  const { _data, _appendLog, _recordOutcome } = createState(simulatorContext, stateKey);
  const { _roll, _playerAtaka, _playerZashtita, _enemyName, _enemyNameSafe, _ready, _firstBloodLimit, _runRound, _checkBattleEnd, _resetBattle } = createCombat(simulatorContext);

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // First-blood fights (initial enemy endurance 10) restore half the player's lost points after either outcome.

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

  function _setupAutocomplete(inputId, dropdownId, onSelect) {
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
      const list = _enemyList || [];
      const ql = q.trim().toLowerCase();
      matches = ql ? list.filter(e => e.name.toLowerCase().includes(ql)) : list;
      if (!matches.length) { closeDropdown(); return; }
      dropdown.innerHTML = matches.map((e, i) =>
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('ui.short_attack')}:${e.attack ?? '?'} ${t('ui.short_defence')}:${e.defense ?? '?'} ${t('ui.short_mastery')}:${e.pb ?? '?'} ${t('ui.short_endurance')}:${e.hp ?? '?'}</span></li>`
      ).join('');
      activeIdx = -1;
      dropdown.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }

    function select(enemy) {
      if (!enemy) return;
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

  // ── Render ───────────────────────────────────────────────────────────────────

  function _setVal(id, v) { const el = document.getElementById(id); if (el) el.value = v; }

  function _renderInputs(skipEnemyPick) {
    const d = _data();
    if (!d) return;
    _setVal(elementId('p-sila'), d.player.sila);
    _setVal(elementId('p-barzina'), d.player.barzina);
    _setVal(elementId('p-lovkost'), d.player.lovkost);
    _setVal(elementId('p-reflekt'), d.player.reflekt);
    _setVal(elementId('p-bm'), d.player.bm);
    _setVal(elementId('p-izdr'), d.player.izdr);
    _setVal(elementId('p-izdrmax'), d.player.izdrMax);
    const atakaSel = document.getElementById(elementId('p-atakastat'));
    if (atakaSel) atakaSel.value = d.player.atakaStat;
    document.getElementById(elementId('p-ataka')).textContent = String(_playerAtaka(d));
    document.getElementById(elementId('p-zashtita')).textContent = String(_playerZashtita(d));

    if (!skipEnemyPick) _setVal(elementId('enemy-pick'), d.enemy.name);
    _setVal(elementId('enemy-ataka'), d.enemy.ataka);
    _setVal(elementId('enemy-zashtita'), d.enemy.zashtita);
    _setVal(elementId('enemy-bm'), d.enemy.bm);
    _setVal(elementId('enemy-izdr'), d.enemy.izdr);
    _setVal(elementId('enemy-izdrmax'), d.enemy.izdrMax);
    const nlChk = document.getElementById(elementId('enemy-nonlethal'));
    if (nlChk) nlChk.checked = !!d.enemy.nonlethal;

    const status = document.getElementById(elementId('status'));
    if (d.battleOutcome === 'loss' || d.player.izdr <= 0) {
      status.textContent = t('status.fallen');
    } else if (d.battleOutcome === 'win' || d.enemy.izdr <= 0) {
      status.textContent = t('status.defeated', { enemy: _enemyName(d) });
    } else if (!_ready(d)) {
      status.textContent = t('status.not_ready');
    } else {
      status.textContent = '';
    }
    document.getElementById(elementId('round')).disabled = !_ready(d) || d.player.izdr <= 0 || d.enemy.izdr <= 0;
  }

  function _renderLog() {
    const d = _data();
    const el = document.getElementById(elementId('log'));
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(elementId('history-summary'));
    const listEl = document.getElementById(elementId('history-list'));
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
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${date}</span>
      </div>`;
    }).join('');
  }

  function _renderAll() {
    _renderInputs(true);
    _renderLog();
    _renderHistory();
  }

  function render() {
    const overlay = document.getElementById(elementId('overlay'));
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
    document.getElementById(elementId('overlay')).classList.add('active');
  }

  function closePanel() {
    document.getElementById(elementId('overlay'))?.classList.remove('active');
  }

  function setVisible(visible) {
    const btn = document.getElementById(elementId('btn'));
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closePanel();
  }

  // ── Init ──────────────────────────────────────────────────────────────────────

  function init() {
    const overlay = document.createElement('div');
    overlay.id        = elementId('overlay');
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('ui.title')}</span>
          <button id="${elementId('close')}" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="inv-edit-row"><span class="inv-edit-label bsim-stat-label">${t('ui.player')}</span></div>
              ${_numField(t('ui.sila'), elementId('p-sila'))}
              ${_numField(t('ui.barzina'), elementId('p-barzina'))}
              ${_numField(t('ui.lovkost'), elementId('p-lovkost'))}
              ${_numField(t('ui.reflekt'), elementId('p-reflekt'))}
              ${_numField(t('ui.bm'), elementId('p-bm'))}
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('ui.ataka_stat')}</span>
                <select id="${elementId('p-atakastat')}" class="bsim-select">
                  <option value="barzina">${t('ui.ataka_stat_barzina')}</option>
                  <option value="lovkost">${t('ui.ataka_stat_lovkost')}</option>
                </select>
              </div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('ui.ataka')}</span>
                <span id="${elementId('p-ataka')}"></span>
              </div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('ui.zashtita')}</span>
                <span id="${elementId('p-zashtita')}"></span>
              </div>
              ${_numField(t('ui.izdr'), elementId('p-izdr'))}
              ${_numField(t('ui.izdrmax'), elementId('p-izdrmax'))}
            </div>
            <div class="bsim-side">
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${elementId('enemy-pick')}" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${elementId('enemy-pick-dropdown')}">
                  <ul id="${elementId('enemy-pick-dropdown')}" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('ui.enemy_ataka'), elementId('enemy-ataka'))}
              ${_numField(t('ui.enemy_zashtita'), elementId('enemy-zashtita'))}
              ${_numField(t('ui.enemy_bm'), elementId('enemy-bm'))}
              ${_numField(t('ui.enemy_izdr'), elementId('enemy-izdr'))}
              ${_numField(t('ui.enemy_izdrmax'), elementId('enemy-izdrmax'))}
              <div class="inv-edit-row">
                <label class="inv-edit-label bsim-stat-label"><input type="checkbox" id="${elementId('enemy-nonlethal')}"> ${t('ui.nonlethal')}</label>
              </div>
            </div>
            <div id="${elementId('status')}" class="bsim-status"></div>
            <div class="inv-modal-ftr">
              <button id="${elementId('round')}" class="inv-add-btn bsim-action-primary">${t('btn.round')}</button>
              <button id="${elementId('reset')}" class="inv-add-btn">${t('btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history">
              <summary id="${elementId('history-summary')}">${t('history.summary', { n: 0 })}</summary>
              <div id="${elementId('history-list')}" class="bsim-history-list"></div>
            </details>
            <div id="${elementId('log')}" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = elementId('btn');
    btn.innerHTML     = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', openPanel);
    document.getElementById(elementId('close')).addEventListener('click', closePanel);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closePanel(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== elementId('overlay')),
      open:  openPanel,
      close: closePanel,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closePanel();
    });

    document.getElementById(elementId('round')).addEventListener('click', _runRound);
    document.getElementById(elementId('reset')).addEventListener('click', _resetBattle);

    document.getElementById(elementId('p-atakastat')).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.player.atakaStat = e.target.value === 'lovkost' ? 'lovkost' : 'barzina';
      saveState();
      _renderInputs(true);
    });

    document.getElementById(elementId('enemy-nonlethal')).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.enemy.nonlethal = e.target.checked;
      saveState();
    });

    document.getElementById(elementId('enemy-pick')).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemy.name = e.target.value;
      saveState();
    });
    _setupAutocomplete(elementId('enemy-pick'), elementId('enemy-pick-dropdown'), enemy => {
      const d = _data();
      if (!d) return;
      selectOpponent(d, enemy, getEncounterRules()[enemy.name]);
      saveState();
      _renderInputs(true);
    });

    const fieldMap = {
      [elementId('p-sila')]: ['player', 'sila'], [elementId('p-barzina')]: ['player', 'barzina'],
      [elementId('p-lovkost')]: ['player', 'lovkost'], [elementId('p-reflekt')]: ['player', 'reflekt'],
      [elementId('p-bm')]: ['player', 'bm'], [elementId('p-izdr')]: ['player', 'izdr'], [elementId('p-izdrmax')]: ['player', 'izdrMax'],
      [elementId('enemy-ataka')]: ['enemy', 'ataka'], [elementId('enemy-zashtita')]: ['enemy', 'zashtita'],
      [elementId('enemy-bm')]: ['enemy', 'bm'], [elementId('enemy-izdr')]: ['enemy', 'izdr'], [elementId('enemy-izdrmax')]: ['enemy', 'izdrMax'],
    };
    for (const [id, path] of Object.entries(fieldMap)) {
      const input = document.getElementById(id);
      input.addEventListener('change', () => {
        const d = _data();
        if (!d) return;
        const val = Math.max(0, parseInt(input.value, 10) || 0);
        d[path[0]][path[1]] = val;
        saveState();
        _renderInputs(true);
      });
    }
    overlay.querySelectorAll('.inv-qty-btn').forEach(btn2 => {
      btn2.addEventListener('click', () => {
        const input = document.getElementById(btn2.dataset.id);
        if (!input) return;
        const delta = parseInt(btn2.dataset.delta, 10);
        input.value = (parseInt(input.value, 10) || 0) + delta;
        input.dispatchEvent(new Event('change'));
      });
    });
  }

  function _numField(label, id, width, readonly) {

    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <div class="inv-qty-wrap">
          ${readonly ? '' : `<button class="inv-qty-btn" data-id="${id}" data-delta="-1">−</button>`}
          <input id="${id}" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric"${readonly ? ' readonly' : ''}${width ? ` style="width:${width}"` : ''}>
          ${readonly ? '' : `<button class="inv-qty-btn" data-id="${id}" data-delta="1">+</button>`}
        </div>
      </div>`;
  }

  return { init, render, setVisible };
}
