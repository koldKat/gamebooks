import { definition, rosterRules } from './definition.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { createEffects } from './effects.js';
import { canSwapGroupTarget } from '../../engines/fighting-fantasy/group-battle-combat.js';


// Battle Simulator (Dead of Night, book 236)
// Fighting Fantasy: opposed 2d6 + SKILL; ties miss, normal wounds cost 2 STAMINA.
// Luck modifies a landed hit; narrative bonuses and unmodeled effects are entered manually.
// EVIL and narrative resolutions are outside combat.

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

export function createDeadOfNightPanel({ stateKey, i18nPrefix }, roster) {
  const field = name => `${stateKey}-${name}`;
  const t = (key, values) => translate(key.replace(/^battlesim236\./, `${i18nPrefix}.`), values);
  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({
    MYURR_RULES: roster.myurrRules, SERVANT_NAME_RULES: roster.servantRules,
    SVG_SKULL, SVG_TROPHY, _appendLog, _data, _effectiveSkill, _enemyName,
    _enemyNameSafe, _notReady, _recordOutcome, _renderAll, _roll1d6, _roll2d6, currentPlaythrough,
    _resetEncounterKnobs, _settleEncounter, escapeHtml, saveState, showAlert, t,
  });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext, stateKey);
  const { _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _effectiveSkill, _resetEncounterKnobs, _useEncounter, _setGroupSize, _settleEncounter, _swapGroupTarget, _runRound, _testLuck, _skipLuck, _useHolyWater, _allocateHolyWater, _resetBattle } = createCombat(simulatorContext);
  const { _useHeroism } = createEffects(simulatorContext);
  // END SIMULATOR WIRING

  // ── Combat ───────────────────────────────────────────────────────────────────

  // Test Your Luck after a hit lands: costs 1 LUCK regardless of outcome.

  // ── Heroism Potion (sec.78) ─────────────────────────────────────────────────

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(field('status'));
    if (!d || !el) return;
    const notReady = _notReady(d);
    const hasEnemy = d.enemy.staminaMax > 0;
    if (notReady)                                    el.innerHTML = t('battlesim236.status.not_ready');
    else if (d.player.stamina <= 0)                   el.innerHTML = t('battlesim236.status.fallen', { skull: SVG_SKULL });
    else if (d.encounterProgress?.destination)        el.textContent = t('battlesim236.status.continue', { section: d.encounterProgress.destination });
    else if (hasEnemy && d.enemy.stamina <= 0 && !d.encounterProgress?.opponents?.length)
      el.innerHTML = t('battlesim236.status.victory', { trophy: SVG_TROPHY });
    else                                               el.innerHTML = '';
    const over = notReady || d.player.stamina <= 0 || (hasEnemy && d.enemy.stamina <= 0) || d.encounterProgress?.stopped;
    const roundBlocked = over || !hasEnemy || !!d.pendingLuckQueue.length;
    const waterDamage = d.encounterProgress?.waterDamage || 0;
    const waterPreparation = d.encounterRules?.preparationWater;
    const canPrepare = waterPreparation && !d.roundsThisBattle && !d.encounterProgress.preparationUsed;
    document.getElementById(field('round')).disabled = roundBlocked || waterDamage > 0;
    document.getElementById(field('holy-water')).disabled = roundBlocked || (!d.player.myurrFight && !canPrepare) || !(d.player.holyWater > 0);
    const holyWaterDisplay = d.player.myurrFight || waterPreparation ? '' : 'none';
    document.getElementById(field('holy-water-row')).style.display = holyWaterDisplay;
    document.getElementById(field('player-holy-water')).closest('.inv-edit-row').style.display = holyWaterDisplay;
    const distribution = document.getElementById(field('water-allocation'));
    distribution.replaceChildren();
    if (waterDamage) {
      const prompt = document.createElement('p');
      prompt.textContent = t('battlesim236.ui.allocate_water', { damage: waterDamage });
      distribution.append(prompt);
      [d.enemy, ...d.encounterProgress.opponents].forEach((opponent, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'inv-edit-done';
        button.textContent = `${opponent.name} (${opponent.stamina})`;
        button.disabled = !opponent.stamina;
        button.addEventListener('click', () => _allocateHolyWater(index));
        distribution.append(button);
      });
    }
    const group = d.encounterRules?.group;
    const size = document.getElementById(field('group-count'));
    size.closest('.inv-edit-row').style.display = group?.variable ? '' : 'none';
    const swap = document.getElementById(field('swap-target'));
    swap.style.display = group?.simultaneous ? '' : 'none';
    swap.disabled = !canSwapGroupTarget(d);
    const locked = Boolean(d.pendingLuckQueue.length || (d.roundsThisBattle && !over));
    for (const control of document.querySelectorAll(`#${stateKey}-setup input, #${stateKey}-setup button`)) {
      control.disabled = locked;
    }
    document.getElementById(field('luck-yes')).disabled = notReady || !d.pendingLuckQueue.length || d.player.luck <= 0;
    document.getElementById(field('luck-no')).disabled  = notReady || !d.pendingLuckQueue.length;
    document.getElementById(field('heroism')).disabled =
      notReady || d.player.heroismUsedThisFight ||
      (d.roundsThisBattle > 0 && d.player.stamina > 0 && d.enemy.stamina > 0);
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(field('history-summary'));
    const listEl = document.getElementById(field('history-list'));
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('battlesim236.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim236.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim236.history.won') : t('battlesim236.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${t('battlesim236.ui.stamina')} ${h.playerStamina}/${h.playerStaminaMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = document.getElementById(field('log'));
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    document.getElementById(field('player-skill')).value      = d.player.skill;
    document.getElementById(field('player-skillmax')).value   = d.player.skillInitial;
    document.getElementById(field('player-stamina')).value    = Math.min(d.player.stamina, d.player.staminaInitial);
    document.getElementById(field('player-staminamax')).value = d.player.staminaInitial;
    document.getElementById(field('player-luck')).value       = d.player.luck;
    document.getElementById(field('player-luckmax')).value    = d.player.luckInitial;
    document.getElementById(field('player-atkmod')).value     = d.player.attackModifier;

    document.getElementById(field('player-holy-water')).value = d.player.holyWater ?? 0;

    const rollBtn = document.getElementById(field('roll'));
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('battlesim236.btn.rolled') : t('battlesim236.btn.roll');

    document.getElementById(field('item-sword')).checked = d.player.demonSlayingSword;
    document.getElementById(field('item-armour')).checked = d.player.thickArmour;
    document.getElementById(field('item-myurr')).checked = d.player.myurrFight;
    document.getElementById(field('heroism')).disabled =
      _notReady(d) || d.player.heroismUsedThisFight ||
      (d.roundsThisBattle > 0 && d.player.stamina > 0 && d.enemy.stamina > 0);
    document.getElementById(field('heroism-used')).textContent =
      d.player.heroismUsedThisFight ? t('battlesim236.ui.heroism_used') : '';

    document.getElementById(field('enemy-pick')).value    = d.enemy.name;
    document.getElementById(field('enemy-skill')).value   = d.enemy.skill;
    document.getElementById(field('enemy-stamina')).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    document.getElementById(field('enemy-staminamax')).value = d.enemy.staminaMax;
    document.getElementById(field('group-count')).value = 1 + (d.encounterRules?.group?.opponents.length ?? 0);
    document.getElementById(field('group-roster')).textContent = d.encounterProgress?.opponents?.map(
      enemy => `${enemy.name} (${enemy.skill}/${enemy.stamina})`
    ).join(' · ') ?? '';

    const pendingEl = document.getElementById(field('luck-prompt'));
    pendingEl.style.display = d.pendingLuckQueue.length ? '' : 'none';

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function renderSim236() {
    const overlay = document.getElementById(field('overlay'));
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { closeSim236(); return; }
    _renderAll();
  }

  function openSim236() {
    if (!_data()) {
      showAlert(t('battlesim.no_active_playthrough'));
      return;
    }
    _renderAll();
    document.getElementById(field('overlay')).classList.add('active');
  }

  function closeSim236() {
    document.getElementById(field('overlay'))?.classList.remove('active');
  }

  function setSim236Visible(visible) {
    const btn = document.getElementById(field('btn'));
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closeSim236();
  }

  // ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      await roster.loadRoster(apiFetch);
      _enemyList = roster.getEnemies() ?? [];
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
      const list = (_enemyList || []).filter(enemy => !enemy.stats?.deadOfNightGroupMember);
      const ql = q.trim().toLowerCase();
      const label = enemy => enemy.stats?.deadOfNight?.label || enemy.name;
      matches = ql ? list.filter(enemy => `${label(enemy)} ${enemy.name}`.toLowerCase().includes(ql)) : list;
      if (!matches.length) { closeDropdown(); return; }
      dropdown.innerHTML = matches.map((e, i) =>
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(label(e))}<span class="ac-sub">${t('battlesim236.ui.skill')} ${e.attack ?? '?'} · ${t('battlesim236.ui.stamina')} ${e.hp ?? '?'}</span></li>`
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

  function initSim236() {
    const overlay = document.createElement('div');
    overlay.id        = field('overlay');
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
              <div class="bsim-side-title">${t('battlesim236.ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${stateKey}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim236.btn.roll')}</button>
              </div>
              ${_numField(t('battlesim236.ui.skill'), field('player-skill'))}
              ${_numField(t('battlesim236.ui.skill_initial'), field('player-skillmax'))}
              ${_numField(t('battlesim236.ui.stamina'), field('player-stamina'))}
              ${_numField(t('battlesim236.ui.stamina_initial'), field('player-staminamax'))}
              ${_numField(t('battlesim236.ui.luck'), field('player-luck'))}
              ${_numField(t('battlesim236.ui.luck_initial'), field('player-luckmax'))}
              ${_numField(t('battlesim236.ui.atkmod'), field('player-atkmod'))}
              ${_numField(t('battlesim236.ui.holy_water'), field('player-holy-water'))}
              <div class="inv-edit-row bsim-ae-row">
                <span id="${stateKey}-heroism-used" class="bsim-ae-display"></span>
                <button id="${stateKey}-heroism" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim236.btn.heroism')}</button>
              </div>
            </div>
            <div class="bsim-side" id="${stateKey}-setup">
              <div class="bsim-side-title">${t('battlesim236.ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim236.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                  <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim236.ui.skill'), field('enemy-skill'))}
              ${_numField(t('battlesim236.ui.stamina'), field('enemy-stamina'))}
              ${_numField(t('battlesim236.ui.stamina_max'), field('enemy-staminamax'))}
              ${_numField(t('battlesim236.ui.group_count'), field('group-count'))}
              <button id="${stateKey}-custom" class="inv-edit-done" type="button">${t('battlesim236.btn.custom')}</button>
              <p id="${stateKey}-group-roster"></p>
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-item-sword" class="inv-edit-check"> ${t('battlesim236.ui.item_sword')}</label>
              </div>
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-item-armour" class="inv-edit-check"> ${t('battlesim236.ui.item_armour')}</label>
              </div>
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-item-myurr" class="inv-edit-check"> ${t('battlesim236.ui.item_myurr')}</label>
              </div>
            </div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <button id="${stateKey}-swap-target" class="inv-edit-done" type="button">${t('battlesim236.btn.swap_target')}</button>
            <div id="${stateKey}-holy-water-row" class="inv-edit-row" hidden>
              <button id="${stateKey}-holy-water" class="inv-edit-done" type="button">${t('battlesim236.btn.holy_water')}</button>
            </div>
            <div id="${stateKey}-water-allocation"></div>
            <div id="${stateKey}-luck-prompt" class="inv-edit-row bsim-heal-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim236.btn.luck_prompt')}</span>
              <button id="${stateKey}-luck-yes" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim236.btn.luck_yes')}</button>
              <button id="${stateKey}-luck-no" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim236.btn.luck_no')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${t('battlesim236.btn.round')}</button>
              <button id="${stateKey}-reset" class="inv-add-btn">${t('battlesim236.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history">
              <summary id="${stateKey}-history-summary">${t('battlesim236.history.summary', { n: 0 })}</summary>
              <div id="${stateKey}-history-list" class="bsim-history-list"></div>
            </details>
            <div id="${stateKey}-log" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = field('btn');
    btn.innerHTML     = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', openSim236);
    document.getElementById(field('close')).addEventListener('click', closeSim236);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim236(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== field('overlay')),
      open:  openSim236,
      close: closeSim236,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim236();
    });

    document.getElementById(field('round')).addEventListener('click', _runRound);
    document.getElementById(field('reset')).addEventListener('click', _resetBattle);
    document.getElementById(field('luck-yes')).addEventListener('click', _testLuck);
    document.getElementById(field('luck-no')).addEventListener('click', _skipLuck);
    document.getElementById(field('heroism')).addEventListener('click', _useHeroism);
    document.getElementById(field('holy-water')).addEventListener('click', _useHolyWater);
    document.getElementById(field('swap-target')).addEventListener('click', _swapGroupTarget);
    document.getElementById(field('custom')).addEventListener('click', () => {
      const d = _data();
      if (!d) return;
      _resetEncounterKnobs(d);
      d.enemy = { name: '', skill: 0, stamina: 0, staminaMax: 0 };
      d.roundsThisBattle = 0;
      d.pendingLuckQueue = [];
      saveState();
      _renderAll();
    });

    document.getElementById(field('roll')).addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.skillInitial   = _roll1d6() + 6;
      d.player.staminaInitial = _roll2d6() + 12;
      d.player.luckInitial    = _roll1d6() + 6;
      d.player.skill   = d.player.skillInitial;
      d.player.stamina = d.player.staminaInitial;
      d.player.luck    = d.player.luckInitial;
      d.rolled = true;
      _appendLog(d, t('battlesim236.log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial }));
      saveState();
      _renderAll();
    });

    document.getElementById(field('enemy-pick')).addEventListener('input', e => {
      const d = _data();
      if (!d || d.encounterRules) return;
      d.enemy.name = e.target.value;
      saveState();
    });

    const ITEM_CHECKBOX_MAP = {
      [field('item-sword')]:  'demonSlayingSword',
      [field('item-armour')]: 'thickArmour',
      [field('item-myurr')]:  'myurrFight',
    };
    overlay.querySelectorAll('.inv-edit-check').forEach(cb => {
      cb.addEventListener('change', e => {
        const d = _data();
        if (!d) return;
        const key = ITEM_CHECKBOX_MAP[e.target.id];
        if (!key) return;
        d.player[key] = e.target.checked;
        saveState();
        _renderAll();
      });
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [field('group-count')]:       ['group', 'count'],
      [field('player-skill')]:      ['player', 'skill'],
      [field('player-skillmax')]:   ['player', 'skillInitial'],
      [field('player-stamina')]:    ['player', 'stamina'],
      [field('player-staminamax')]: ['player', 'staminaInitial'],
      [field('player-luck')]:       ['player', 'luck'],
      [field('player-luckmax')]:    ['player', 'luckInitial'],
      [field('player-atkmod')]:     ['player', 'attackModifier'],
      [field('player-holy-water')]: ['player', 'holyWater'],
      [field('enemy-skill')]:       ['enemy', 'skill'],
      [field('enemy-stamina')]:     ['enemy', 'stamina'],
      [field('enemy-staminamax')]:  ['enemy', 'staminaMax'],
    };
    function _applyField(id, val) {
      if (id === field('group-count')) {
        _setGroupSize(val);
        return;
      }
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      val = id === field('player-atkmod') ? Number(val) : Math.max(0, val);
      if (id === field('player-skill')) val = Math.min(val, d.player.skillInitial);
      if (id === field('player-stamina')) val = Math.min(val, d.player.staminaInitial);
      if (id === field('player-luck')) val = Math.min(val, d.player.luckInitial);
      if (id === field('enemy-stamina')) val = Math.min(val, d.enemy.staminaMax);
      d[map[0]][map[1]] = val;
      if (id === field('player-skillmax')) d.player.skill = Math.min(d.player.skill, val);
      if (id === field('player-staminamax')) d.player.stamina = Math.min(d.player.stamina, val);
      if (id === field('player-luckmax')) d.player.luck = Math.min(d.player.luck, val);
      if (id === field('enemy-staminamax')) d.enemy.stamina = Math.min(d.enemy.stamina, val);
      saveState();
      _renderInputs();
    }
    overlay.querySelectorAll(`.inv-qty-input[id^="${stateKey}-"]`).forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      const allowNegative = input.id === field('player-atkmod');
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
        const allowNegative = btnEl.dataset.id === field('player-atkmod');
        const next = (allowNegative ? Math.max(-99, Number(input.value) || 0) : Math.max(0, Number(input.value) || 0)) + Number(btnEl.dataset.delta);
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete(field('enemy-pick'), field('enemy-pick-dropdown'), enemy => {
      const d = _data();
      if (!d) return;
      const continuesFight = Boolean(enemy.stats?.deadOfNight?.phase &&
        d.encounterRules?.nextPhase === enemy.stats.deadOfNight.phase &&
        d.encounterProgress?.destination === enemy.stats.deadOfNight.phase && d.enemy.stamina > 0);
      const stamina = continuesFight ? d.enemy.stamina : enemy.hp;
      d.enemy.name = enemy.name;
      if (enemy.attack != null) d.enemy.skill = enemy.attack;
      if (enemy.hp != null)     { d.enemy.stamina = stamina; d.enemy.staminaMax = enemy.hp; }
      d.roundsThisBattle = 0;
      d.pendingLuckQueue = [];
      _useEncounter(d, { ...enemy, continuesFight });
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
  return { init: initSim236, render: renderSim236, setVisible: setSim236Visible };
}

export const { init, render, setVisible } = createDeadOfNightPanel(definition, rosterRules);
export { init as initSim236, render as renderSim236, setVisible as setSim236Visible };
