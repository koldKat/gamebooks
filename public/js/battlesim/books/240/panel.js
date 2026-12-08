import { definition, MAX_PROVISIONS, PROVISIONS_HEAL, WEAPONS, ARMOURS, SIDE_WOUND_DMG, DISARM_MARGIN, MAX_SIDE_ENEMIES, SHADOW_RULES } from './definition.js';
import { createState, setupShadowEncounter } from './state.js';
import { createCombat } from './combat.js';
import { createEffects } from './effects.js';

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

export function createShadowWarriorsPanel(book = definition, rules = SHADOW_RULES) {
  const { stateKey, i18nPrefix } = book;
  const t = (key, values) => translate(
    key.startsWith('battlesim240.') ? i18nPrefix + key.slice('battlesim240'.length) : key,
    values,
  );

  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({ ALL_PANEL_OVERLAY_IDS, SHADOW_RULES: rules, ARMOURS, DISARM_MARGIN, MAX_PROVISIONS, MAX_SIDE_ENEMIES, PROVISIONS_HEAL, SIDE_WOUND_DMG, SVG_SKULL, SVG_TROPHY, WEAPONS, _absorbHit, _addSideEnemy, _appendLog, _data, _eatProvisions, _effectiveSkill, _empowerSpear, _enemyName, _enemyNameSafe, _loadEnemyList, _notReady, _numField, _recordOutcome, _removeSideEnemy, _renderAll, _renderHistory, _renderInputs, _renderLog, _renderSideEnemiesHtml, _renderStatus, _resetBattle, _roll1d6, _roll2d6, _rollForSkull, _rollSpearLifeForce, _runRound, _setupEnemyAutocomplete, _sideEnemyNameSafe, _skipLuck, _testLuck, _useSpearAutoWin, _woundValues, apiFetch, closeSim240, currentPlaythrough, escapeHtml, getPlayBtnRow, initSim240, openSim240, registerPanelShortcut, renderSim240, saveState, stateKey, setSim240Visible, shortcutLabel, showAlert, t });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext);
  const { _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _sideEnemyNameSafe, _effectiveSkill, _woundValues, _absorbHit, _runRound, _testLuck, _skipLuck, _resetBattle, _rollForSkull, _rollSpearLifeForce, _empowerSpear, _addSideEnemy, _removeSideEnemy } = createCombat(simulatorContext);
  const { _useSpearAutoWin, _eatProvisions } = createEffects(simulatorContext);
  // END SIMULATOR WIRING

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(`${stateKey}-status`);
    if (!d || !el) return;
    const notReady = _notReady(d);
    const hasEnemy = d.enemy.staminaMax > 0 || d.disarmMode;
    if (notReady)                                     el.innerHTML = t('battlesim240.status.not_ready');
    else if (d.player.stamina <= 0)                   el.innerHTML = `${SVG_SKULL} ${t('battlesim240.status.fallen')}`;
    else if (d.encounterFinished && d.enemy.stamina > 0) el.textContent = t('battlesim240.status.round_limit');
    else if (hasEnemy && d.enemy.stamina <= 0)         el.innerHTML = `${SVG_TROPHY} ${t('battlesim240.status.victory')}`;
    else                                               el.innerHTML = '';
    const over = d.encounterFinished || notReady || d.player.stamina <= 0 || (hasEnemy && d.enemy.stamina <= 0);
    const pending = d.pendingLuckQueue.length > 0;
    document.getElementById(`${stateKey}-round`).disabled = over || pending;
    document.getElementById(`${stateKey}-luck-yes`).disabled = notReady || !pending || d.player.luck <= 0;
    document.getElementById(`${stateKey}-luck-no`).disabled  = notReady || !pending;
    document.getElementById(`${stateKey}-provisions`).disabled =
      notReady || d.player.provisionsLeft <= 0 || d.player.stamina >= d.player.staminaInitial ||
      (d.roundsThisBattle > 0 && d.player.stamina > 0 && d.enemy.stamina > 0);
    document.getElementById(`${stateKey}-skull-roll`).disabled = notReady || over || !d.immuneToWounds || pending ||
      (d.correctedCombatRules && (!d.roundsThisBattle || d.skullRollRound === d.roundsThisBattle));
    document.getElementById(`${stateKey}-spear-autowin`).disabled = notReady || over || !d.player.hasSpear || d.player.spearLifeForce <= 0 || pending ||
      (d.correctedCombatRules && (d.voivodDefensive || d.immuneToWounds));
    document.getElementById(`${stateKey}-spear-empower`).disabled = notReady || over || !d.voivodDefensive || !d.player.hasSpear || d.player.spearLifeForce <= 0 || pending ||
      (d.correctedCombatRules && (!d.roundsThisBattle || d.empowerSpearRound === d.roundsThisBattle));
    document.getElementById(`${stateKey}-spear-roll`).disabled = d.player.spearRolled;
  }

  function _renderSideEnemiesHtml(d) {
    if (d.encounter && (d.encounter.sequential || d.encounter.simultaneous)) {
      const remaining = d.sideEnemies.map((enemy, index) => {
        if (enemy.stamina === undefined || enemy.stamina <= 0) return '';
        const canTarget = d.encounter.simultaneous && !d.encounterFinished && !d.pendingLuckQueue.length;
        return `<div class="inv-edit-row bsim-ae-row">
          <span>${escapeHtml(enemy.name)} · ${enemy.stamina}/${enemy.staminaMax}</span>
          ${canTarget ? `<button type="button" class="inv-edit-done bsim-tech-btn" data-target="${index}">${t('battlesim240.btn.target')}</button>` : ''}
        </div>`;
      }).join('');
      const canPrune = d.encounter.pruneFromEnd && d.encounterRosterSize > 1 && d.roundsThisBattle === 0;
      const prune = canPrune ? `<button type="button" class="inv-edit-done bsim-tech-btn" data-prune>
        ${t('battlesim240.btn.prune')}
      </button>` : '';
      return remaining + prune;
    }
    if (!d.groupFight) return '';
    return `
      <div class="bsim-side-title">${t('battlesim240.ui.side_enemies')}</div>
      ${d.sideEnemies.map((s, i) => `
        <div class="inv-edit-row bsim-ae-row">
          <input type="text" class="inv-edit-input bsim-side-name" data-idx="${i}" placeholder="${t('battlesim240.ui.side_default', { n: i + 1 })}" value="${escapeHtml(s.name)}">
          <input type="text" class="inv-edit-input inv-qty-input bsim-side-skill" data-idx="${i}" inputmode="numeric" value="${s.skill}" style="max-width:4rem">
          <button class="inv-edit-done bsim-tech-btn" data-idx="${i}" id="${stateKey}-side-remove-${i}">${t('battlesim240.btn.remove')}</button>
        </div>`).join('')}
      <button id="${stateKey}-side-add" class="inv-edit-done bsim-ae-roll-btn" type="button" ${d.sideEnemies.length >= MAX_SIDE_ENEMIES ? 'disabled' : ''}>${t('battlesim240.btn.add_side_enemy')}</button>`;
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(`${stateKey}-history-summary`);
    const listEl = document.getElementById(`${stateKey}-history-list`);
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('battlesim240.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim240.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim240.history.won') : t('battlesim240.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${t('battlesim240.ui.stamina')} ${h.playerStamina}/${h.playerStaminaMax} · ${date}</span>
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

    const rollBtn = document.getElementById(`${stateKey}-roll`);
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('battlesim240.btn.rolled') : t('battlesim240.btn.roll');

    document.getElementById(`${stateKey}-weapon`).value = d.player.weapon;
    document.getElementById(`${stateKey}-weapon`).disabled = !!d.pendingLuckQueue.length;
    document.getElementById(`${stateKey}-armour`).value = d.player.armour;
    document.getElementById(`${stateKey}-armour`).disabled = !!d.pendingLuckQueue.length;
    document.getElementById(`${stateKey}-armour-hits`).textContent =
      d.player.armour === 'none' ? '' : t('battlesim240.ui.armour_hits_left', { n: d.player.armourHitsLeft, max: ARMOURS[d.player.armour].hitsMax });

    document.getElementById(`${stateKey}-provisions-left`).textContent = `${d.player.provisionsLeft}/${MAX_PROVISIONS}`;

    document.getElementById(`${stateKey}-enemy-pick`).value    = d.enemy.name;
    document.getElementById(`${stateKey}-enemy-skill`).value   = d.enemy.skill;
    document.getElementById(`${stateKey}-enemy-stamina`).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    document.getElementById(`${stateKey}-enemy-staminamax`).value = d.enemy.staminaMax;

    const ring = document.getElementById(`${stateKey}-rabbam-ring`);
    ring.closest('.inv-edit-row').hidden = !d.encounter?.shadowWarrior;
    ring.checked = !!d.player.hasRabbamRing;
    ring.disabled = d.roundsThisBattle > 0;
    document.getElementById(`${stateKey}-group-fight`).checked = d.groupFight;
    document.getElementById(`${stateKey}-group-fight`).disabled = !!d.encounter;
    document.getElementById(`${stateKey}-side-list`).innerHTML = _renderSideEnemiesHtml(d);
    document.getElementById(`${stateKey}-disarm-mode`).checked = d.disarmMode;
    document.getElementById(`${stateKey}-immune`).checked = d.immuneToWounds;
    document.getElementById(`${stateKey}-voivod-thrives`).checked = d.voivodThrives;
    document.getElementById(`${stateKey}-voivod-thrives`).disabled = !!d.pendingLuckQueue.length;
    document.getElementById(`${stateKey}-voivod-defensive`).checked = d.voivodDefensive;

    document.getElementById(`${stateKey}-spear-lifeforce`).textContent =
      d.player.spearRolled ? String(d.player.spearLifeForce) : t('battlesim240.ui.spear_not_rolled');

    const pendingEl = document.getElementById(`${stateKey}-luck-prompt`);
    pendingEl.style.display = d.pendingLuckQueue.length ? '' : 'none';

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function renderSim240() {
    const overlay = document.getElementById(`${stateKey}-overlay`);
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { closeSim240(); return; }
    _renderAll();
  }

  function openSim240() {
    if (!_data()) {
      showAlert(t('battlesim.no_active_playthrough'));
      return;
    }
    _renderAll();
    document.getElementById(`${stateKey}-overlay`).classList.add('active');
  }

  function closeSim240() {
    document.getElementById(`${stateKey}-overlay`)?.classList.remove('active');
  }

  function setSim240Visible(visible) {
    const btn = document.getElementById(`${stateKey}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closeSim240();
  }

  // ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${book.id}/enemies`);
      if (!res.ok) return [];
      const roster = await res.json();
      if (!Array.isArray(roster) || !roster.length) return [];
      _enemyList = roster;
      return _enemyList;
    } catch {
      return [];
    }
  }

  function _setupEnemyAutocomplete() {
    const input    = document.getElementById(`${stateKey}-enemy-pick`);
    const dropdown = document.getElementById(`${stateKey}-enemy-pick-dropdown`);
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
        `<li role="option" id="${stateKey}-enemy-pick-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('battlesim240.ui.skill')}: ${e.attack ?? '?'} · ${t('battlesim240.ui.stamina')}: ${e.hp ?? '?'}</span></li>`
      ).join('');
      activeIdx = -1;
      dropdown.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }

    function select(enemy) {
      const d = _data();
      if (!d || !enemy) return;
      const encounter = enemy.stats?.shadowEncounter;
      input.value = enemy.name;
      d.enemy.name = enemy.name;
      d.correctedCombatRules = true;
      if (enemy.attack != null) d.enemy.skill = enemy.attack;
      if (encounter) {
        setupShadowEncounter(d, encounter);
      } else {
        delete d.encounter;
        delete d.encounterFinished;
        if (enemy.hp != null) d.enemy.stamina = d.enemy.staminaMax = enemy.hp;
      }
      d.roundsThisBattle = 0;
      delete d.skullRollRound;
      delete d.empowerSpearRound;
      d.pendingLuckQueue = [];
      closeDropdown();
      saveState();
      _renderAll();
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

  function initSim240() {
    const overlay = document.createElement('div');
    overlay.id        = `${stateKey}-overlay`;
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim240.ui.title')}</span>
          <button id="${stateKey}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim240.ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${stateKey}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim240.btn.roll')}</button>
              </div>
              ${_numField(t('battlesim240.ui.skill'), `${stateKey}-player-skill`)}
              ${_numField(t('battlesim240.ui.skill_initial'), `${stateKey}-player-skillmax`)}
              ${_numField(t('battlesim240.ui.stamina'), `${stateKey}-player-stamina`)}
              ${_numField(t('battlesim240.ui.stamina_initial'), `${stateKey}-player-staminamax`)}
              ${_numField(t('battlesim240.ui.luck'), `${stateKey}-player-luck`)}
              ${_numField(t('battlesim240.ui.luck_initial'), `${stateKey}-player-luckmax`)}
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim240.ui.weapon')}</span>
                <select id="${stateKey}-weapon" class="inv-edit-input bsim-select">
                  <option value="sword">${t('battlesim240.weapon.sword')}</option>
                  <option value="unarmed">${t('battlesim240.weapon.unarmed')}</option>
                  <option value="mace">${t('battlesim240.weapon.mace')}</option>
                  <option value="axe">${t('battlesim240.weapon.axe')}</option>
                </select>
              </div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim240.ui.armour')}</span>
                <select id="${stateKey}-armour" class="inv-edit-input bsim-select">
                  <option value="none">${t('battlesim240.armour.none')}</option>
                  <option value="leather">${t('battlesim240.armour.leather')}</option>
                  <option value="chainmail">${t('battlesim240.armour.chainmail')}</option>
                  <option value="plate">${t('battlesim240.armour.plate')}</option>
                </select>
              </div>
              <div class="inv-edit-row bsim-ae-row">
                <span id="${stateKey}-armour-hits" class="bsim-ae-display"></span>
              </div>
              <div class="inv-edit-row bsim-ae-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim240.ui.provisions')}</span>
                <span id="${stateKey}-provisions-left" class="bsim-ae-display"></span>
                <button id="${stateKey}-provisions" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim240.btn.provisions_eat', { n: PROVISIONS_HEAL })}</button>
              </div>
              <div class="inv-edit-row bsim-ae-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim240.ui.spear_lifeforce')}</span>
                <span id="${stateKey}-spear-lifeforce" class="bsim-ae-display"></span>
                <button id="${stateKey}-spear-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim240.btn.spear_roll')}</button>
              </div>
              <div class="inv-edit-row bsim-ae-row">
                <button id="${stateKey}-spear-autowin" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim240.btn.spear_autowin')}</button>
              </div>
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim240.ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim240.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                  <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim240.ui.skill'), `${stateKey}-enemy-skill`)}
              ${_numField(t('battlesim240.ui.stamina'), `${stateKey}-enemy-stamina`)}
              ${_numField(t('battlesim240.ui.stamina_max'), `${stateKey}-enemy-staminamax`)}
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-group-fight" class="inv-edit-check"> ${t('battlesim240.ui.group_fight')}</label>
              </div>
              <div id="${stateKey}-side-list"></div>
              <div class="inv-edit-row" hidden>
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-rabbam-ring" class="inv-edit-check"> ${t('battlesim240.ui.rabbam_ring')}</label>
              </div>
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-disarm-mode" class="inv-edit-check"> ${t('battlesim240.ui.disarm_mode')}</label>
              </div>
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-immune" class="inv-edit-check"> ${t('battlesim240.ui.immune_mode')}</label>
              </div>
              <div class="inv-edit-row bsim-ae-row">
                <button id="${stateKey}-skull-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim240.btn.skull_roll')}</button>
              </div>
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-voivod-thrives" class="inv-edit-check"> ${t('battlesim240.ui.voivod_thrives')}</label>
              </div>
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-voivod-defensive" class="inv-edit-check"> ${t('battlesim240.ui.voivod_defensive')}</label>
              </div>
              <div class="inv-edit-row bsim-ae-row">
                <button id="${stateKey}-spear-empower" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim240.btn.spear_empower')}</button>
              </div>
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div id="${stateKey}-luck-prompt" class="inv-edit-row bsim-heal-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim240.btn.luck_prompt')}</span>
              <button id="${stateKey}-luck-yes" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim240.btn.luck_yes')}</button>
              <button id="${stateKey}-luck-no" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim240.btn.luck_no')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${t('battlesim240.btn.round')}</button>
              <button id="${stateKey}-reset" class="inv-add-btn">${t('battlesim240.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history">
              <summary id="${stateKey}-history-summary">${t('battlesim240.history.summary', { n: 0 })}</summary>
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

    btn.addEventListener('click', openSim240);
    document.getElementById(`${stateKey}-close`).addEventListener('click', closeSim240);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim240(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${stateKey}-overlay`),
      open:  openSim240,
      close: closeSim240,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim240();
    });

    document.getElementById(`${stateKey}-round`).addEventListener('click', _runRound);
    document.getElementById(`${stateKey}-reset`).addEventListener('click', _resetBattle);
    document.getElementById(`${stateKey}-luck-yes`).addEventListener('click', _testLuck);
    document.getElementById(`${stateKey}-luck-no`).addEventListener('click', _skipLuck);
    document.getElementById(`${stateKey}-provisions`).addEventListener('click', _eatProvisions);
    document.getElementById(`${stateKey}-skull-roll`).addEventListener('click', _rollForSkull);
    document.getElementById(`${stateKey}-spear-roll`).addEventListener('click', _rollSpearLifeForce);
    document.getElementById(`${stateKey}-spear-autowin`).addEventListener('click', _useSpearAutoWin);
    document.getElementById(`${stateKey}-spear-empower`).addEventListener('click', _empowerSpear);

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
      _appendLog(d, t('battlesim240.log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial }));
      saveState();
      _renderAll();
    });

    document.getElementById(`${stateKey}-weapon`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      if (d.pendingLuckQueue.length) { _renderInputs(); return; }
      d.player.weapon = e.target.value;
      saveState();
      _renderInputs();
    });

    document.getElementById(`${stateKey}-armour`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      if (d.pendingLuckQueue.length) { _renderInputs(); return; }
      d.player.armour = e.target.value;
      d.player.armourHitsLeft = ARMOURS[e.target.value].hitsMax;
      saveState();
      _renderInputs();
    });

    document.getElementById(`${stateKey}-rabbam-ring`).addEventListener('change', e => {
      const d = _data();
      if (!d || d.roundsThisBattle > 0) return;
      d.player.hasRabbamRing = e.target.checked;
      saveState();
    });

    document.getElementById(`${stateKey}-group-fight`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.groupFight = e.target.checked;
      saveState();
      _renderInputs();
    });

    document.getElementById(`${stateKey}-disarm-mode`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.disarmMode = e.target.checked;
      saveState();
    });

    document.getElementById(`${stateKey}-immune`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.immuneToWounds = e.target.checked;
      saveState();
      _renderInputs();
    });

    document.getElementById(`${stateKey}-voivod-thrives`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      if (d.pendingLuckQueue.length) { _renderInputs(); return; }
      d.voivodThrives = e.target.checked;
      saveState();
    });

    document.getElementById(`${stateKey}-voivod-defensive`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.voivodDefensive = e.target.checked;
      saveState();
      _renderInputs();
    });

    document.getElementById(`${stateKey}-side-list`).addEventListener('click', e => {
      const d = _data();
      const target = e.target.closest('button');
      if (d?.encounter && target) {
        if (target.hasAttribute('data-target') && !d.pendingLuckQueue.length && !d.encounterFinished) {
          const index = Number(target.dataset.target);
          const enemy = d.sideEnemies[index];
          if (!enemy?.stamina || !d.encounter.simultaneous) return;
          [d.enemy, d.sideEnemies[index]] = [enemy, d.enemy];
        } else if (target.hasAttribute('data-prune') && d.encounter.pruneFromEnd &&
            d.roundsThisBattle === 0 && d.encounterRosterSize > 1) {
          setupShadowEncounter(d, d.encounter, d.encounterRosterSize - 1);
        } else return;
        saveState();
        _renderAll();
        return;
      }
      if (e.target.id === `${stateKey}-side-add`) { _addSideEnemy(); return; }
      if (e.target.id.startsWith(`${stateKey}-side-remove-`)) { _removeSideEnemy(+e.target.dataset.idx); return; }
    });
    document.getElementById(`${stateKey}-side-list`).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      const idx = +e.target.dataset.idx;
      if (Number.isNaN(idx) || !d.sideEnemies[idx]) return;
      if (e.target.classList.contains('bsim-side-name')) {
        d.sideEnemies[idx].name = e.target.value;
      } else if (e.target.classList.contains('bsim-side-skill')) {
        const raw = String(e.target.value).replace(/[^0-9]/g, '');
        if (raw !== e.target.value) e.target.value = raw;
        d.sideEnemies[idx].skill = Number(raw) || 0;
      }
      saveState();
    });

    document.getElementById(`${stateKey}-enemy-pick`).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      if (d.encounter) {
        delete d.encounter;
        delete d.encounterFinished;
        d.disarmMode = d.immuneToWounds = d.voivodThrives = d.voivodDefensive = d.groupFight = false;
        d.sideEnemies = [];
        d.roundsThisBattle = 0;
        delete d.skullRollRound;
        delete d.empowerSpearRound;
      }
      d.enemy.name = e.target.value;
      saveState();
      _renderInputs();
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [`${stateKey}-player-skill`]:      ['player', 'skill'],
      [`${stateKey}-player-skillmax`]:   ['player', 'skillInitial'],
      [`${stateKey}-player-stamina`]:    ['player', 'stamina'],
      [`${stateKey}-player-staminamax`]: ['player', 'staminaInitial'],
      [`${stateKey}-player-luck`]:       ['player', 'luck'],
      [`${stateKey}-player-luckmax`]:    ['player', 'luckInitial'],
      [`${stateKey}-enemy-skill`]:       ['enemy', 'skill'],
      [`${stateKey}-enemy-stamina`]:        ['enemy', 'stamina'],
      [`${stateKey}-enemy-staminamax`]:     ['enemy', 'staminaMax'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      val = Math.max(0, val);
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
    overlay.querySelectorAll('.inv-qty-input[id^="${stateKey}-"]').forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      input.addEventListener('input', () => {
        const raw = String(input.value).replace(/[^0-9]/g, '');
        if (raw !== input.value) input.value = raw;
        _applyField(input.id, Number(raw) || 0);
      });
    });
    overlay.querySelectorAll('.inv-qty-btn[data-id^="${stateKey}-"]').forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const input = document.getElementById(btnEl.dataset.id);
        if (!input || !FIELD_MAP[btnEl.dataset.id]) return;
        const next = Math.max(0, (Number(input.value) || 0) + Number(btnEl.dataset.delta));
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete();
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

  return { init: initSim240, render: renderSim240, setVisible: setSim240Visible };
}

export const { init, render, setVisible } = createShadowWarriorsPanel();
export { init as initSim240, render as renderSim240, setVisible as setSim240Visible };
