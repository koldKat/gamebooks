import { definition, MAX_PROVISIONS, PROVISIONS_HEAL, SIDE_WOUND_DMG, MAX_TABASHA_USES } from './definition.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { createEffects } from './effects.js';

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

export function createChasmsPanel({ id: bookId, stateKey, i18nPrefix }) {
  const t = (key, vars) => translate(
    key.startsWith('battlesim.') || key === 'btn.close' ? key : `${i18nPrefix}.${key}`,
    vars,
  );

  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({ stateKey, ALL_PANEL_OVERLAY_IDS, MAX_PROVISIONS, MAX_TABASHA_USES, PROVISIONS_HEAL, SIDE_WOUND_DMG, SVG_SKULL, SVG_TROPHY, _appendLog, _callTabasha, _data, _eatProvisions, _enemyList, _enemyName, _enemyNameSafe, _firstRoundOverride, _loadEnemyList, _notReady, _numField, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _renderStatus, _resetBattle, _resetEncounterKnobs, _roll1d6, _roll2d6, _runRound, _setupEnemyAutocomplete, _sideEnemyNameSafe, _skipLuck, _testLuck, apiFetch, closePanel, bookId, currentPlaythrough, escapeHtml, getPlayBtnRow, initPanel, openPanel, registerPanelShortcut, renderPanel, saveState, setPanelVisible, shortcutLabel, showAlert, t });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext);
  const { _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _sideEnemyNameSafe, _resetEncounterKnobs, _firstRoundOverride, _runRound, _testLuck, _skipLuck, _resetBattle, _callTabasha } = createCombat(simulatorContext);
  const { _eatProvisions } = createEffects(simulatorContext);
  // END SIMULATOR WIRING
  // Battle Simulator (Chasms of Malice, book 226)
  // Fighting Fantasy: opposed 2d6 + SKILL; ties miss, normal wounds cost 2 STAMINA.
  // Luck modifies a landed hit; narrative bonuses and unmodeled effects are entered manually.
  // Tabasha's chosen companion role is fixed for the adventure.

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // Uncapped (not trimmed to a rolling window) - the admin dashboard aggregates
  // battle counts app-wide from this array, so per-user history needs to be a
  // true lifetime total.

  // ── Combat ───────────────────────────────────────────────────────────────────

  // Test Your Luck after a hit lands: costs 1 LUCK regardless of outcome.

  // ── Provisions / Tabasha ────────────────────────────────────────────────────

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(`${stateKey}-status`);
    if (!d || !el) return;
    const notReady = _notReady(d);
    const hasEnemy = d.enemy.staminaMax > 0;
    if (notReady)                                    el.innerHTML = t('status.not_ready');
    else if (d.player.stamina <= 0)                   el.innerHTML = t('status.fallen', { skull: SVG_SKULL });
    else if (hasEnemy && d.enemy.stamina <= 0)         el.innerHTML = t('status.victory', { trophy: SVG_TROPHY });
    else                                               el.innerHTML = '';
    const over = notReady || d.player.stamina <= 0 || (hasEnemy && d.enemy.stamina <= 0);
    const mode = document.getElementById(`${stateKey}-one-strike`);
    mode.checked = d.oneStrike;
    mode.disabled = !over && d.roundsThisBattle > 0;
    document.getElementById(`${stateKey}-paired`).disabled = d.oneStrike;
    document.getElementById(`${stateKey}-side-fields`).style.display = d.pairedFight && !d.oneStrike ? '' : 'none';
    document.getElementById(`${stateKey}-round`).disabled = over || !!d.pendingLuckQueue.length;
    document.getElementById(`${stateKey}-luck-yes`).disabled = notReady || !d.pendingLuckQueue.length || d.player.luck <= 0;
    document.getElementById(`${stateKey}-luck-no`).disabled  = notReady || !d.pendingLuckQueue.length;
    document.getElementById(`${stateKey}-provisions`).disabled =
      notReady || d.player.provisionsLeft <= 0 || d.player.stamina >= d.player.staminaInitial ||
      (d.roundsThisBattle > 0 && d.player.stamina > 0 && d.enemy.stamina > 0);
    document.getElementById(`${stateKey}-tabasha-call`).disabled =
      notReady || d.player.tabashaUsesLeft <= 0 ||
      (d.roundsThisBattle > 0 && d.player.stamina > 0 && d.enemy.stamina > 0);
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(`${stateKey}-history-summary`);
    const listEl = document.getElementById(`${stateKey}-history-list`);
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
    const el = document.getElementById(`${stateKey}-log`);
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    document.getElementById(`${stateKey}-player-skill`).value      = d.player.skill;
    document.getElementById(`${stateKey}-player-skillmax`).value   = d.player.skillInitial;
    document.getElementById(`${stateKey}-player-stamina`).value    = Math.min(d.player.stamina, d.player.staminaInitial);
    document.getElementById(`${stateKey}-player-staminamax`).value = d.player.staminaInitial;
    document.getElementById(`${stateKey}-player-luck`).value       = d.player.luck;
    document.getElementById(`${stateKey}-player-luckmax`).value    = d.player.luckInitial;
    document.getElementById(`${stateKey}-player-atkmod`).value     = d.player.attackModifier;

    const rollBtn = document.getElementById(`${stateKey}-roll`);
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('btn.rolled') : t('btn.roll');

    const tabashaSel = document.getElementById(`${stateKey}-tabasha-stat`);
    tabashaSel.value = d.player.tabashaStat;
    tabashaSel.disabled = d.rolled;
    document.getElementById(`${stateKey}-tabasha-uses`).textContent = t('ui.uses_left', { n: d.player.tabashaUsesLeft });

    document.getElementById(`${stateKey}-provisions-left`).textContent = `${d.player.provisionsLeft}/${MAX_PROVISIONS}`;

    document.getElementById(`${stateKey}-enemy-pick`).value    = d.enemy.name;
    document.getElementById(`${stateKey}-enemy-skill`).value   = d.enemy.skill;
    document.getElementById(`${stateKey}-enemy-stamina`).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    document.getElementById(`${stateKey}-enemy-staminamax`).value = d.enemy.staminaMax;
    document.getElementById(`${stateKey}-enemy-wounddmg`).value   = d.player.enemyWoundDamage;
    document.getElementById(`${stateKey}-enemy-winhits`).value    = d.player.winAfterHits;
    document.getElementById(`${stateKey}-enemy-firstwin`).checked = d.player.enemyAutoWinFirstRound;

    document.getElementById(`${stateKey}-paired`).checked = d.pairedFight;
    document.getElementById(`${stateKey}-side-pick`).value = d.sideEnemy.name;
    document.getElementById(`${stateKey}-side-skill`).value = d.sideEnemy.skill;
    document.getElementById(`${stateKey}-side-staminamax`).value = d.sideEnemy.staminaMax;

    const pendingEl = document.getElementById(`${stateKey}-luck-prompt`);
    pendingEl.style.display = d.pendingLuckQueue.length ? '' : 'none';

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function renderPanel() {
    const overlay = document.getElementById(`${stateKey}-overlay`);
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
    document.getElementById(`${stateKey}-overlay`).classList.add('active');
  }

  function closePanel() {
    document.getElementById(`${stateKey}-overlay`)?.classList.remove('active');
  }

  function setPanelVisible(visible) {
    const btn = document.getElementById(`${stateKey}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closePanel();
  }

  // ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${bookId}/enemies`);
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

  function initPanel() {
    if (document.getElementById(`${stateKey}-overlay`)) return;
    const overlay = document.createElement('div');
    overlay.id        = `${stateKey}-overlay`;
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
              ${_numField(t('ui.skill'), `${stateKey}-player-skill`)}
              ${_numField(t('ui.skill_initial'), `${stateKey}-player-skillmax`)}
              ${_numField(t('ui.stamina'), `${stateKey}-player-stamina`)}
              ${_numField(t('ui.stamina_initial'), `${stateKey}-player-staminamax`)}
              ${_numField(t('ui.luck'), `${stateKey}-player-luck`)}
              ${_numField(t('ui.luck_initial'), `${stateKey}-player-luckmax`)}
              ${_numField(t('ui.atkmod'), `${stateKey}-player-atkmod`)}
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('ui.tabasha_stat')}</span>
                <select id="${stateKey}-tabasha-stat" class="inv-edit-input bsim-select">
                  <option value="skill">${escapeHtml(t('ui.skill'))}</option>
                  <option value="luck">${escapeHtml(t('ui.luck'))}</option>
                </select>
              </div>
              <div class="inv-edit-row bsim-ae-row">
                <span id="${stateKey}-tabasha-uses" class="bsim-ae-display"></span>
                <button id="${stateKey}-tabasha-call" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('btn.tabasha_call')}</button>
              </div>
              <div class="inv-edit-row bsim-ae-row">
                <span class="inv-edit-label bsim-stat-label">${t('ui.provisions')}</span>
                <span id="${stateKey}-provisions-left" class="bsim-ae-display"></span>
                <button id="${stateKey}-provisions" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('btn.provisions_eat', { n: PROVISIONS_HEAL })}</button>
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
              ${_numField(t('ui.skill'), `${stateKey}-enemy-skill`)}
              ${_numField(t('ui.stamina'), `${stateKey}-enemy-stamina`)}
              ${_numField(t('ui.stamina_max'), `${stateKey}-enemy-staminamax`)}
              ${_numField(t('ui.wound_dmg'), `${stateKey}-enemy-wounddmg`)}
              ${_numField(t('ui.win_after_hits'), `${stateKey}-enemy-winhits`)}
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-enemy-firstwin" class="inv-edit-check"> ${t('ui.enemy_firstwin_toggle')}</label>
              </div>
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-one-strike" class="inv-edit-check"> ${t('ui.one_strike')}</label>
              </div>
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-paired" class="inv-edit-check"> ${t('ui.paired_toggle')}</label>
              </div>
              <div id="${stateKey}-side-fields" style="display:none">
                <div class="inv-edit-row">
                  <span class="inv-edit-label bsim-stat-label">${t('ui.pick')}</span>
                  <div class="autocomplete-wrap bsim-enemy-ac">
                    <input id="${stateKey}-side-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-side-pick-dropdown">
                    <ul id="${stateKey}-side-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                  </div>
                </div>
                ${_numField(t('ui.skill'), `${stateKey}-side-skill`)}
                ${_numField(t('ui.stamina_max'), `${stateKey}-side-staminamax`)}
              </div>
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div id="${stateKey}-luck-prompt" class="inv-edit-row bsim-heal-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('btn.luck_prompt')}</span>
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
    btn.id            = `${stateKey}-btn`;
    btn.innerHTML     = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', openPanel);
    document.getElementById(`${stateKey}-close`).addEventListener('click', closePanel);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closePanel(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${stateKey}-overlay`),
      open:  openPanel,
      close: closePanel,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closePanel();
    });

    document.getElementById(`${stateKey}-round`).addEventListener('click', _runRound);
    document.getElementById(`${stateKey}-reset`).addEventListener('click', _resetBattle);
    document.getElementById(`${stateKey}-luck-yes`).addEventListener('click', _testLuck);
    document.getElementById(`${stateKey}-luck-no`).addEventListener('click', _skipLuck);
    document.getElementById(`${stateKey}-provisions`).addEventListener('click', _eatProvisions);
    document.getElementById(`${stateKey}-tabasha-call`).addEventListener('click', _callTabasha);

    document.getElementById(`${stateKey}-roll`).addEventListener('click', () => {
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

    document.getElementById(`${stateKey}-tabasha-stat`).addEventListener('change', e => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.tabashaStat = e.target.value;
      saveState();
    });

    document.getElementById(`${stateKey}-enemy-pick`).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemy.name = e.target.value;
      saveState();
    });

    document.getElementById(`${stateKey}-side-pick`).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.sideEnemy.name = e.target.value;
      saveState();
    });

    document.getElementById(`${stateKey}-one-strike`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.oneStrike = e.target.checked;
      d.oneStrikeWins = 0;
      if (d.oneStrike && !d.enemy.staminaMax) {
        d.enemy.stamina = 1;
        d.enemy.staminaMax = 1;
      }
      saveState();
      _renderAll();
    });

    document.getElementById(`${stateKey}-paired`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.pairedFight = e.target.checked;
      saveState();
      _renderInputs();
    });

    document.getElementById(`${stateKey}-enemy-firstwin`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.player.enemyAutoWinFirstRound = e.target.checked;
      saveState();
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [`${stateKey}-player-skill`]:      ['player', 'skill'],
      [`${stateKey}-player-skillmax`]:   ['player', 'skillInitial'],
      [`${stateKey}-player-stamina`]:    ['player', 'stamina'],
      [`${stateKey}-player-staminamax`]: ['player', 'staminaInitial'],
      [`${stateKey}-player-luck`]:       ['player', 'luck'],
      [`${stateKey}-player-luckmax`]:    ['player', 'luckInitial'],
      [`${stateKey}-player-atkmod`]:     ['player', 'attackModifier'],
      [`${stateKey}-enemy-skill`]:       ['enemy', 'skill'],
      [`${stateKey}-enemy-stamina`]:        ['enemy', 'stamina'],
      [`${stateKey}-enemy-staminamax`]:     ['enemy', 'staminaMax'],
      [`${stateKey}-enemy-wounddmg`]:       ['player', 'enemyWoundDamage'],
      [`${stateKey}-enemy-winhits`]:        ['player', 'winAfterHits'],
      [`${stateKey}-side-skill`]:        ['sideEnemy', 'skill'],
      [`${stateKey}-side-staminamax`]:   ['sideEnemy', 'staminaMax'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      // Attack modifier is the one field allowed to go negative - every other
      // field stays clamped to 0 or above.
      val = id === `${stateKey}-player-atkmod` ? Number(val) : Math.max(0, val);
      if (id === `${stateKey}-player-skill`) val = Math.min(val, d.player.skillInitial);
      if (id === `${stateKey}-player-stamina`) val = Math.min(val, d.player.staminaInitial);
      if (id === `${stateKey}-player-luck`) val = Math.min(val, d.player.luckInitial);
      if (id === `${stateKey}-enemy-stamina`) val = Math.min(val, d.enemy.staminaMax);
      d[map[0]][map[1]] = val;
      if (id === `${stateKey}-player-skillmax`) d.player.skill = Math.min(d.player.skill, val);
      if (id === `${stateKey}-player-staminamax`) d.player.stamina = Math.min(d.player.stamina, val);
      if (id === `${stateKey}-player-luckmax`) d.player.luck = Math.min(d.player.luck, val);
      if (id === `${stateKey}-enemy-staminamax`) d.enemy.stamina = Math.min(d.enemy.stamina, val);
      saveState();
      _renderInputs();
    }
    overlay.querySelectorAll(`.inv-qty-input[id^="${stateKey}-"]`).forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      const allowNegative = input.id === `${stateKey}-player-atkmod`;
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
        const allowNegative = btnEl.dataset.id === `${stateKey}-player-atkmod`;
        const next = (allowNegative ? Math.max(-99, Number(input.value) || 0) : Math.max(0, Number(input.value) || 0)) + Number(btnEl.dataset.delta);
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete(`${stateKey}-enemy-pick`, `${stateKey}-enemy-pick-dropdown`, enemy => {
      const d = _data();
      if (!d) return;
      d.enemy.name = enemy.name;
      if (enemy.attack != null) d.enemy.skill = enemy.attack;
      if (enemy.hp != null)     { d.enemy.stamina = enemy.hp; d.enemy.staminaMax = enemy.hp; }
      d.roundsThisBattle = 0;
      d.pendingLuckQueue = [];
      _resetEncounterKnobs(d);
      const oneStrikeCount = enemy.stats?.oneStrikeCount;
      if (Number.isSafeInteger(oneStrikeCount) && oneStrikeCount > 0) {
        d.oneStrike = true;
        d.oneStrikeCount = oneStrikeCount;
        d.enemy.stamina = 1;
        d.enemy.staminaMax = 1;
      }
      saveState();
      _renderAll();
    });
    _setupEnemyAutocomplete(`${stateKey}-side-pick`, `${stateKey}-side-pick-dropdown`, enemy => {
      const d = _data();
      if (!d) return;
      d.sideEnemy.name = enemy.name;
      if (enemy.attack != null) d.sideEnemy.skill = enemy.attack;
      if (enemy.hp != null)     d.sideEnemy.staminaMax = enemy.hp;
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

export const { init, render, setVisible } = createChasmsPanel(definition);
export { init as initSim226, render as renderSim226, setVisible as setSim226Visible };
