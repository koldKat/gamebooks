import { createState } from './group-battle-state.js';
import { applyGroupBattlePreset, canSwapGroupTarget, createCombat } from './group-battle-combat.js';
import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

// Opposed Fighting Fantasy rounds with configurable simultaneous side attackers.
const SIDE_WOUND_DMG = 2;

export function createGroupBattlePanel(definition) {
  const { stateKey, i18nPrefix, maxExtraAttackers: MAX_EXTRA_ATTACKERS } = definition;
  const idOf = suffix => `${stateKey}-${suffix}`;
  const t = (key, params) => translate(key.startsWith('battlesim.') || key === 'btn.close' ? key : `${i18nPrefix}.${key}`, params);
  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, MAX_EXTRA_ATTACKERS, SIDE_WOUND_DMG, SVG_SKULL, SVG_TROPHY, _appendLog, _data, _emptySideEnemy, _enemyDefeated, _enemyList, _enemyName, _enemyNameSafe, _loadEnemyList, _notReady, _numField, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _renderStatus, _resetBattle, _resetEncounterKnobs, _roll1d6, _roll2d6, _runRound, _setupEnemyAutocomplete, _sideBlock, _sideEnemyNameSafe, _skipLuck, _testLuck, apiFetch, close, currentPlaythrough, escapeHtml, stateKey, getPlayBtnRow, init, open, registerPanelShortcut, render, saveState, setVisible, shortcutLabel, showAlert, t });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext);
  const { _emptySideEnemy, _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _sideEnemyNameSafe, _enemyDefeated, _resetEncounterKnobs, _runRound, _testLuck, _skipLuck, _resetBattle, _swapGroupTarget, _escapeGroup } = createCombat(simulatorContext);
  // END SIMULATOR WIRING

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(idOf('status'));
    if (!d || !el) return;
    const notReady = _notReady(d);
    const victory = d.enemy.staminaMax > 0 && _enemyDefeated(d)
      && !d.encounterProgress?.opponents?.length && !d.encounterRules?.group?.reserveRounds;
    if (notReady)                                    el.innerHTML = t('status.not_ready');
    else if (d.player.stamina <= 0)                   el.innerHTML = t('status.fallen', { skull: SVG_SKULL });
    else if (victory)                                el.innerHTML = t('status.victory', { trophy: SVG_TROPHY });
    else if (d.encounterProgress?.stopped)            el.textContent = t('status.encounter_complete');
    else                                               el.innerHTML = '';
    const over = notReady || d.player.stamina <= 0 || victory || d.encounterProgress?.stopped;
    document.getElementById(idOf('round')).disabled = over || !!d.pendingLuckQueue.length;
    const disarmTest = d.pendingLuckQueue[0]?.kind === 'avoid-disarm';
    document.getElementById(idOf('luck-yes')).disabled = notReady || !d.pendingLuckQueue.length || (d.player.luck <= 0 && !disarmTest);
    document.getElementById(idOf('luck-no')).disabled = notReady || !d.pendingLuckQueue.length || disarmTest;
    document.getElementById(idOf('luck-label')).textContent = t(disarmTest ? 'btn.luck_disarm' : 'btn.luck_prompt');
    const swap = document.getElementById(idOf('swap-target'));
    const other = d.encounterProgress?.opponents?.[0];
    swap.hidden = !d.encounterRules?.group?.simultaneous || !other;
    swap.disabled = over || !canSwapGroupTarget(d);
    if (!swap.hidden) swap.textContent = t('btn.swap_target', { name: other.name });
    const escape = document.getElementById(idOf('escape-group'));
    escape.hidden = !d.encounterRules?.group?.escapeWhenUnhurt;
    escape.disabled = over || !d.encounterProgress?.canEscape || d.pendingLuckQueue.length > 0;
    if (!escape.hidden) escape.textContent = t('btn.escape_group');
    swap.parentElement.style.display = swap.hidden && escape.hidden ? 'none' : '';
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(idOf('history-summary'));
    const listEl = document.getElementById(idOf('history-list'));
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('history.won') : t('history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${t('ui.stamina')} ${h.playerStamina}/${h.playerStaminaMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = document.getElementById(idOf('log'));
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    document.getElementById(idOf('player-skill')).value      = d.player.skill;
    document.getElementById(idOf('player-skillmax')).value   = d.player.skillInitial;
    document.getElementById(idOf('player-stamina')).value    = Math.min(d.player.stamina, d.player.staminaInitial);
    document.getElementById(idOf('player-staminamax')).value = d.player.staminaInitial;
    document.getElementById(idOf('player-luck')).value       = d.player.luck;
    document.getElementById(idOf('player-luckmax')).value    = d.player.luckInitial;
    document.getElementById(idOf('player-atkmod')).value     = d.player.attackModifier;

    const rollBtn = document.getElementById(idOf('roll'));
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('btn.rolled') : t('btn.roll');

    document.getElementById(idOf('enemy-pick')).value    = d.enemy.name;
    document.getElementById(idOf('enemy-skill')).value   = d.enemy.skill;
    document.getElementById(idOf('enemy-stamina')).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    document.getElementById(idOf('enemy-staminamax')).value = d.enemy.staminaMax;
    document.getElementById(idOf('enemy-wounddmg')).value   = d.player.enemyWoundDamage;
    document.getElementById(idOf('player-wounddmg')).value  = d.player.playerWoundDamage;
    document.getElementById(idOf('enemy-threshold')).value  = d.player.enemyDefeatThreshold;
    document.getElementById(idOf('enemy-firstwin')).checked = d.player.enemyAutoWinFirstRound;

    const hasPresetGroup = Boolean(d.encounterRules?.group);
    document.getElementById(idOf('extra-count')).value = d.extraAttackers;
    document.getElementById(idOf('extra-count-field')).hidden = hasPresetGroup;
    for (let i = 0; i < MAX_EXTRA_ATTACKERS; i++) {
      const side = d.sideEnemies[i] || _emptySideEnemy();
      const block = document.getElementById(`${stateKey}-side${i}-block`);
      if (block) block.style.display = !hasPresetGroup && i < d.extraAttackers ? '' : 'none';
      const pickEl = document.getElementById(`${stateKey}-side${i}-pick`);
      if (pickEl) pickEl.value = side.name;
      const skillEl = document.getElementById(`${stateKey}-side${i}-skill`);
      if (skillEl) skillEl.value = side.skill;
      const maxEl = document.getElementById(`${stateKey}-side${i}-staminamax`);
      if (maxEl) maxEl.value = side.staminaMax;
    }

    const pendingEl = document.getElementById(idOf('luck-prompt'));
    pendingEl.style.display = d.pendingLuckQueue.length ? '' : 'none';

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function render() {
    const overlay = document.getElementById(idOf('overlay'));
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
    document.getElementById(idOf('overlay')).classList.add('active');
  }

  function close() {
    document.getElementById(idOf('overlay'))?.classList.remove('active');
  }

  function setVisible(visible) {
    const btn = document.getElementById(idOf('btn'));
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) close();
  }

  // ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${definition.id}/enemies`);
      _enemyList = res.ok ? await res.json() : [];
    } catch (_) {
      _enemyList = [];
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
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('ui.skill')}:${e.attack ?? '?'} ${t('ui.stamina')}:${e.hp ?? '?'}</span></li>`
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

  // ── Init ──────────────────────────────────────────────────────────────────────

  function init() {
    const overlay = document.createElement('div');
    overlay.id        = idOf('overlay');
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim.title')}</span>
          <button id="${stateKey}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${t('ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${stateKey}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('btn.roll')}</button>
              </div>
              ${_numField(t('ui.skill'), idOf('player-skill'))}
              ${_numField(t('ui.skill_initial'), idOf('player-skillmax'))}
              ${_numField(t('ui.stamina'), idOf('player-stamina'))}
              ${_numField(t('ui.stamina_initial'), idOf('player-staminamax'))}
              ${_numField(t('ui.luck'), idOf('player-luck'))}
              ${_numField(t('ui.luck_initial'), idOf('player-luckmax'))}
              ${_numField(t('ui.atkmod'), idOf('player-atkmod'))}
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
              ${_numField(t('ui.skill'), idOf('enemy-skill'))}
              ${_numField(t('ui.stamina'), idOf('enemy-stamina'))}
              ${_numField(t('ui.stamina_max'), idOf('enemy-staminamax'))}
              ${_numField(t('ui.wound_dmg'), idOf('enemy-wounddmg'))}
              ${_numField(t('ui.player_wound_dmg'), idOf('player-wounddmg'))}
              ${_numField(t('ui.defeat_threshold'), idOf('enemy-threshold'))}
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-enemy-firstwin" class="inv-edit-check"> ${t('ui.enemy_firstwin_toggle')}</label>
              </div>
              <div id="${idOf('extra-count-field')}">${_numField(t('ui.extra_attackers'), idOf('extra-count'))}</div>
              ${Array.from({ length: MAX_EXTRA_ATTACKERS }, (_, i) => _sideBlock(i)).join('')}
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div class="inv-edit-row" style="display:none">
              <button id="${stateKey}-swap-target" class="inv-edit-done" type="button" hidden></button>
              <button id="${stateKey}-escape-group" class="inv-edit-done" type="button" hidden></button>
            </div>
            <div id="${stateKey}-luck-prompt" class="inv-edit-row bsim-heal-row" style="display:none">
              <span id="${idOf('luck-label')}" class="inv-edit-label bsim-stat-label">${t('btn.luck_prompt')}</span>
              <button id="${stateKey}-luck-yes" class="inv-edit-done bsim-heal-btn" type="button">${t('btn.luck_yes')}</button>
              <button id="${stateKey}-luck-no" class="inv-edit-done bsim-heal-btn" type="button">${t('btn.luck_no')}</button>
            </div>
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
    btn.id            = idOf('btn');
    btn.innerHTML     = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', open);
    document.getElementById(idOf('close')).addEventListener('click', close);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) close(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== idOf('overlay')),
      open:  open,
      close: close,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) close();
    });

    document.getElementById(idOf('round')).addEventListener('click', _runRound);
    document.getElementById(idOf('reset')).addEventListener('click', _resetBattle);
    document.getElementById(idOf('swap-target')).addEventListener('click', _swapGroupTarget);
    document.getElementById(idOf('escape-group')).addEventListener('click', _escapeGroup);
    document.getElementById(idOf('luck-yes')).addEventListener('click', _testLuck);
    document.getElementById(idOf('luck-no')).addEventListener('click', _skipLuck);

    document.getElementById(idOf('roll')).addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.skillInitial   = _roll1d6() + 6;
      d.player.staminaInitial = _roll2d6() + 12;
      d.player.luckInitial    = _roll1d6() + 6;
      d.player.skill   = d.player.skillInitial;
      d.player.stamina = d.player.staminaInitial;
      d.player.luck    = d.player.luckInitial;
      d.rolled = true;
      _appendLog(d, t('log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial }));
      saveState();
      _renderAll();
    });

    document.getElementById(idOf('enemy-pick')).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      if (d.encounterRules && d.enemy.name !== e.target.value) {
        d.pendingLuckQueue = [];
        applyGroupBattlePreset(d);
        _resetEncounterKnobs(d);
      }
      d.enemy.name = e.target.value;
      saveState();
    });

    for (let i = 0; i < MAX_EXTRA_ATTACKERS; i++) {
      document.getElementById(`${stateKey}-side${i}-pick`).addEventListener('input', e => {
        const d = _data();
        if (!d) return;
        d.sideEnemies[i].name = e.target.value;
        saveState();
      });
    }

    document.getElementById(idOf('enemy-firstwin')).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.player.enemyAutoWinFirstRound = e.target.checked;
      saveState();
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [idOf('player-skill')]:      ['player', 'skill'],
      [idOf('player-skillmax')]:   ['player', 'skillInitial'],
      [idOf('player-stamina')]:    ['player', 'stamina'],
      [idOf('player-staminamax')]: ['player', 'staminaInitial'],
      [idOf('player-luck')]:       ['player', 'luck'],
      [idOf('player-luckmax')]:    ['player', 'luckInitial'],
      [idOf('player-atkmod')]:     ['player', 'attackModifier'],
      [idOf('enemy-skill')]:       ['enemy', 'skill'],
      [idOf('enemy-stamina')]:        ['enemy', 'stamina'],
      [idOf('enemy-staminamax')]:     ['enemy', 'staminaMax'],
      [idOf('enemy-wounddmg')]:       ['player', 'enemyWoundDamage'],
      [idOf('player-wounddmg')]:      ['player', 'playerWoundDamage'],
      [idOf('enemy-threshold')]:      ['player', 'enemyDefeatThreshold'],
      [idOf('extra-count')]:          ['root', 'extraAttackers'],
    };
    for (let i = 0; i < MAX_EXTRA_ATTACKERS; i++) {
      FIELD_MAP[idOf(`side${i}-skill`)] = [`side${i}`, 'skill'];
      FIELD_MAP[idOf(`side${i}-staminamax`)] = [`side${i}`, 'staminaMax'];
    }
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      // Allow negative attack modifiers; other fields stay non-negative.
      val = id === idOf('player-atkmod') ? Number(val) : Math.max(0, val);
      if (id === idOf('player-skill')) val = Math.min(val, d.player.skillInitial);
      if (id === idOf('player-stamina')) val = Math.min(val, d.player.staminaInitial);
      if (id === idOf('player-luck')) val = Math.min(val, d.player.luckInitial);
      if (id === idOf('enemy-stamina')) val = Math.min(val, d.enemy.staminaMax);
      if (id === idOf('enemy-threshold')) val = Math.min(val, Math.max(0, d.enemy.staminaMax - 1));
      if (id === idOf('extra-count')) val = Math.min(val, MAX_EXTRA_ATTACKERS);
      if (map[0] === 'root') {
        d[map[1]] = val;
      } else if (map[0].startsWith('side')) {
        const idx = Number(map[0].slice(4));
        d.sideEnemies[idx][map[1]] = val;
      } else {
        d[map[0]][map[1]] = val;
      }
      if (id === idOf('player-skillmax')) d.player.skill = Math.min(d.player.skill, val);
      if (id === idOf('player-staminamax')) d.player.stamina = Math.min(d.player.stamina, val);
      if (id === idOf('player-luckmax')) d.player.luck = Math.min(d.player.luck, val);
      if (id === idOf('enemy-staminamax')) {
        d.enemy.stamina = Math.min(d.enemy.stamina, val);
        d.player.enemyDefeatThreshold = Math.min(d.player.enemyDefeatThreshold, Math.max(0, val - 1));
      }
      saveState();
      _renderInputs();
    }
    overlay.querySelectorAll(`.inv-qty-input[id^="${stateKey}-"]`).forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      const allowNegative = input.id === idOf('player-atkmod');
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
        const allowNegative = btnEl.dataset.id === idOf('player-atkmod');
        const next = (allowNegative ? Math.max(-99, Number(input.value) || 0) : Math.max(0, Number(input.value) || 0)) + Number(btnEl.dataset.delta);
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete(idOf('enemy-pick'), idOf('enemy-pick-dropdown'), enemy => {
      const d = _data();
      if (!d) return;
      d.enemy.name = enemy.name;
      if (enemy.attack != null) d.enemy.skill = enemy.attack;
      if (enemy.hp != null)     { d.enemy.stamina = enemy.hp; d.enemy.staminaMax = enemy.hp; }
      d.roundsThisBattle = 0;
      d.pendingLuckQueue = [];
      _resetEncounterKnobs(d);
      applyGroupBattlePreset(d, enemy.stats?.groupBattle);
      saveState();
      _renderAll();
    });
    for (let i = 0; i < MAX_EXTRA_ATTACKERS; i++) {
      _setupEnemyAutocomplete(`${stateKey}-side${i}-pick`, `${stateKey}-side${i}-pick-dropdown`, enemy => {
        const d = _data();
        if (!d) return;
        d.sideEnemies[i].name = enemy.name;
        if (enemy.attack != null) d.sideEnemies[i].skill = enemy.attack;
        if (enemy.hp != null)     d.sideEnemies[i].staminaMax = enemy.hp;
        saveState();
        _renderAll();
      });
    }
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

  function _sideBlock(i) {

    return `
      <div id="${stateKey}-side${i}-block" style="display:none">
        <div class="inv-edit-row">
          <span class="inv-edit-label bsim-stat-label">${t('ui.extra_attacker', { n: i + 1 })}</span>
          <div class="autocomplete-wrap bsim-enemy-ac">
            <input id="${stateKey}-side${i}-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-side${i}-pick-dropdown">
            <ul id="${stateKey}-side${i}-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
          </div>
        </div>
        ${_numField(t('ui.skill'), `${stateKey}-side${i}-skill`)}
        ${_numField(t('ui.stamina_max'), `${stateKey}-side${i}-staminamax`)}
      </div>`;
  }

  return { init, render, setVisible };
}
