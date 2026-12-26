import { formatDisplayDate } from '../../../core/date-format.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";
import { tetivaRound } from "../tetiva.js";
import { DAMAGE_CAP } from './catalogue.js';

export function createBowstringPanel({ id, stateKey, i18nPrefix }, tetivaEncounter) {
  const t = (key, values) => translate(i18nPrefix + '.' + key, values);
  const dom = suffix => stateKey + '-' + suffix;
  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({
    DAMAGE_CAP, SVG_SKULL, SVG_TROPHY, tetivaEncounter, tetivaRound,
    currentPlaythrough, saveState, escapeHtml, t,
    _appendLog, _battleOver, _data, _enemyName, _enemyNameSafe, _playerLost,
    _playerWon, _recordOutcome, _renderAll, _roll2d6,
  });
  const { _data, _appendLog, _battleOver, _recordOutcome } = createState(simulatorContext, stateKey);
  const { _roll2d6, _enemyName, _enemyNameSafe, _playerWon, _playerLost, _resetEncounterKnobs, _runRound, _resetBattle } = createCombat(simulatorContext);
  // END SIMULATOR WIRING
  // Player hits are counted against a target; enemy damage accumulates toward the troll's limit.
  // The player can override combat modifiers without affecting the reader.

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(dom('status'));
    if (!d || !el) return;
    const hasEnemy = d.enemy.hitsNeeded > 0;
    if (_playerLost(d))                el.innerHTML = t('status.fallen', { skull: SVG_SKULL });
    else if (hasEnemy && _playerWon(d)) el.innerHTML = t('status.victory', { trophy: SVG_TROPHY });
    else                                el.innerHTML = '';
    document.getElementById(dom('round')).disabled = _battleOver(d);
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
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${t('ui.damage_label')} ${h.playerDamage}/${h.damageCap} · ${date}</span>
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

    document.getElementById(dom('player-attack')).value  = d.player.attack;
    document.getElementById(dom('player-defense')).value = d.player.defense;
    document.getElementById(dom('player-damage')).value  = d.player.damage;
    document.getElementById(dom('player-speed')).value = d.player.speed || 0;
    document.getElementById(dom('printed-effects')).hidden = d.printedRules !== 1;
    document.getElementById(dom('enemy-first')).checked = d.combatEffects?.enemyFirst === true;
    document.getElementById(dom('initiative-speed')).checked = d.combatEffects?.initiativeBySpeed === true;
    document.getElementById(dom('variable-defense')).checked = d.combatEffects?.variableDefense === true;

    document.getElementById(dom('enemy-pick')).value   = d.enemy.name;
    document.getElementById(dom('enemy-attack')).value  = d.enemy.attack;
    document.getElementById(dom('enemy-defense')).value = d.enemy.defense;
    document.getElementById(dom('enemy-hitsneeded')).value = d.enemy.hitsNeeded;
    document.getElementById(dom('enemy-hitslanded')).value = d.enemy.hitsLanded;
    document.getElementById(dom('enemy-strikes')).value    = d.enemy.strikesPerRound;
    document.getElementById(dom('kobaldi')).checked = d.kobaldiMode;
    document.getElementById(dom('enemy-strikes-row')).style.display = d.kobaldiMode ? 'none' : '';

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

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${id}/enemies`);
      if (!res.ok) return [];
      _enemyList = await res.json();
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
      const list = _enemyList || [];
      const ql = q.trim().toLowerCase();
      matches = ql ? list.filter(e => e.name.toLowerCase().includes(ql)) : list;
      if (!matches.length) { closeDropdown(); return; }
      dropdown.innerHTML = matches.map((e, i) =>
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('ui.attack')}:${e.attack ?? '?'} ${t('ui.defense')}:${e.defense ?? '?'} ${t('ui.hits')}:${e.hp ?? '?'}</span></li>`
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

  function initPanel() {
    if (document.getElementById(dom('overlay'))) return;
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
              ${_numField(t('ui.attack'), dom('player-attack'))}
              ${_numField(t('ui.defense'), dom('player-defense'))}
              ${_numField(t('ui.damage'), dom('player-damage'))}
              ${_numField(t('ui.speed'), dom('player-speed'))}
              <div id="${stateKey}-printed-effects">
                <label class="inv-edit-row"><span class="inv-edit-label bsim-stat-label">${t('ui.enemy_first')}</span><input id="${stateKey}-enemy-first" type="checkbox"></label>
                <label class="inv-edit-row"><span class="inv-edit-label bsim-stat-label">${t('ui.initiative_speed')}</span><input id="${stateKey}-initiative-speed" type="checkbox"></label>
                <label class="inv-edit-row"><span class="inv-edit-label bsim-stat-label">${t('ui.variable_defense')}</span><input id="${stateKey}-variable-defense" type="checkbox"></label>
              </div>
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                  <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('ui.attack'), dom('enemy-attack'))}
              ${_numField(t('ui.defense'), dom('enemy-defense'))}
              ${_numField(t('ui.hits_needed'), dom('enemy-hitsneeded'))}
              ${_numField(t('ui.hits_landed'), dom('enemy-hitslanded'))}
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('ui.kobaldi_mode')}</span>
                <input id="${stateKey}-kobaldi" type="checkbox">
              </div>
              <div id="${stateKey}-enemy-strikes-row">
                ${_numField(t('ui.strikes_per_round'), dom('enemy-strikes'))}
              </div>
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${t('btn.round')}</button>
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
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closePanel();
    });

    document.getElementById(dom('round')).addEventListener('click', _runRound);
    document.getElementById(dom('reset')).addEventListener('click', _resetBattle);
    for (const [id, key] of [['enemy-first','enemyFirst'],['initiative-speed','initiativeBySpeed'],['variable-defense','variableDefense']]) {
      document.getElementById(`${stateKey}-${id}`).addEventListener('change', e => {
        const d = _data();
        if (!d || d.printedRules !== 1) return;
        d.combatEffects[key] = e.target.checked;
        saveState();
      });
    }

    document.getElementById(dom('enemy-pick')).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemy.name = e.target.value;
      saveState();
    });

    document.getElementById(dom('kobaldi')).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.kobaldiMode = e.target.checked;
      saveState();
      _renderInputs();
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [dom('player-attack')]:     ['player', 'attack'],
      [dom('player-defense')]:    ['player', 'defense'],
      [dom('player-damage')]:     ['player', 'damage'],
      [dom('player-speed')]:      ['player', 'speed'],
      [dom('enemy-attack')]:      ['enemy', 'attack'],
      [dom('enemy-defense')]:     ['enemy', 'defense'],
      [dom('enemy-hitsneeded')]:  ['enemy', 'hitsNeeded'],
      [dom('enemy-hitslanded')]:  ['enemy', 'hitsLanded'],
      [dom('enemy-strikes')]:     ['enemy', 'strikesPerRound'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      val = Math.max(0, val);
      if (id === dom('player-damage')) val = Math.min(val, DAMAGE_CAP);
      if (id === dom('enemy-hitslanded')) val = Math.min(val, d.enemy.hitsNeeded || val);
      d[map[0]][map[1]] = val;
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
        const next = Math.max(0, Number(input.value) || 0) + Number(btnEl.dataset.delta);
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete(dom('enemy-pick'), dom('enemy-pick-dropdown'), enemy => {
      const d = _data();
      if (!d) return;
      d.enemy.name = enemy.name;
      _resetEncounterKnobs(d);
      if (enemy.attack != null)  d.enemy.attack = enemy.attack;
      if (enemy.defense != null) d.enemy.defense = enemy.defense;
      if (enemy.hp != null)      d.enemy.hitsNeeded = enemy.hp;
      if (enemy.pb != null)      d.enemy.strikesPerRound = enemy.pb;
      d.enemy.hitsLanded = 0;
      d.player.damage = 0;
      d.roundsThisBattle = 0;
      d.printedRules = 1;
      d.encounterSection = Number(enemy.name.match(/§(\d+)/)?.[1]) || 0;
      d.combatEffects = tetivaEncounter(d.encounterSection);
      delete d.initiativeEnemyFirst;
      d.kobaldiMode = d.combatEffects.kobaldi;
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
          <input id="${id}" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric">
          <button class="inv-qty-btn" data-id="${id}" data-delta="1">+</button>
        </div>
      </div>`;
  }
  return { init: initPanel, render: renderPanel, setVisible: setPanelVisible };
}
