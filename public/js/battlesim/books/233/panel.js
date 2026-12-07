import { definition, MAX_PROVISIONS, STARTING_PROVISIONS, PROVISIONS_HEAL, SIDE_WOUND_DMG } from './definition.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { createEffects } from './effects.js';

// Battle Simulator (Portal of Evil, book 233)
// Fighting Fantasy: opposed 2d6 + SKILL; ties miss, normal wounds cost 2 STAMINA.
// Luck modifies a landed hit; narrative bonuses and unmodeled effects are entered manually.
// Provisions heal outside combat; no starting potion selector.
import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

export function createPortalOfEvilPanel({ id: bookId, stateKey, i18nPrefix }) {
  const field = name => stateKey + '-' + name;
  const t = (key, vars) => translate(
    key.startsWith('battlesim233.') ? i18nPrefix + key.slice('battlesim233'.length) : key,
    vars,
  );
  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({
    stateKey, currentPlaythrough, saveState, showAlert, t, escapeHtml,
    MAX_PROVISIONS, STARTING_PROVISIONS, PROVISIONS_HEAL, SIDE_WOUND_DMG, SVG_SKULL, SVG_TROPHY,
    _appendLog, _data, _enemyName, _enemyNameSafe, _notReady, _recordOutcome,
    _renderAll, _roll1d6, _roll2d6, _sideEnemyNameSafe,
  });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext);
  const { _selectEncounter, _swapTarget, _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _sideEnemyNameSafe, _resetEncounterKnobs, _runRound, _testLuck, _skipLuck, _resetBattle } = createCombat(simulatorContext);
  const { _eatProvisions } = createEffects(simulatorContext);
  // END SIMULATOR WIRING

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // Keep lifetime outcomes: admin totals require the full history.

  // ── Combat ───────────────────────────────────────────────────────────────────

  // Test Your Luck after a hit lands: costs 1 LUCK regardless of outcome.
  // Same Lucky/Unlucky table as every other FF sim in this app.

  // ── Provisions / Potions ────────────────────────────────────────────────────

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(field('status'));
    if (!d || !el) return;
    const notReady = _notReady(d);
    const hasEnemy = d.enemy.staminaMax > 0;
    if (notReady)                                    el.innerHTML = t('battlesim233.status.not_ready');
    else if (d.player.stamina <= 0)                   el.innerHTML = t('battlesim233.status.fallen', { skull: SVG_SKULL });
    else if (d.encounterStopped === 'paused')          el.textContent = t('battlesim233.status.continue', { section: d.encounterRules.limitDestination });
    else if (hasEnemy && d.enemy.stamina <= 0 && !(d.encounterRules?.defeatableSide && d.sideEnemy.stamina > 0))         el.innerHTML = t('battlesim233.status.victory', { trophy: SVG_TROPHY });
    else                                               el.innerHTML = '';
    const over = notReady || !!d.encounterStopped || d.player.stamina <= 0 || (hasEnemy && d.enemy.stamina <= 0);
    document.getElementById(field('round')).disabled = over || !!d.pendingLuckQueue.length;
    document.getElementById(field('luck-yes')).disabled = notReady || !d.pendingLuckQueue.length || d.player.luck <= 0;
    document.getElementById(field('luck-no')).disabled  = notReady || !d.pendingLuckQueue.length;
    document.getElementById(field('provisions')).disabled =
      notReady || d.player.provisionsLeft <= 0 || d.player.stamina >= d.player.staminaInitial ||
      (d.roundsThisBattle > 0 && !d.encounterStopped && d.player.stamina > 0 && d.enemy.stamina > 0);
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(field('history-summary'));
    const listEl = document.getElementById(field('history-list'));
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('battlesim233.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim233.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim233.history.won') : t('battlesim233.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${t('battlesim233.ui.stamina')} ${h.playerStamina}/${h.playerStaminaMax} · ${date}</span>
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

    const rollBtn = document.getElementById(field('roll'));
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('battlesim233.btn.rolled') : t('battlesim233.btn.roll');

    document.getElementById(field('provisions-left')).textContent = `${d.player.provisionsLeft}/${MAX_PROVISIONS}`;

    document.getElementById(field('enemy-pick')).value    = d.enemy.name;
    document.getElementById(field('enemy-skill')).value   = d.enemy.skill;
    document.getElementById(field('enemy-stamina')).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    document.getElementById(field('enemy-staminamax')).value = d.enemy.staminaMax;
    document.getElementById(field('enemy-wounddmg')).value   = d.player.enemyWoundDamage;
    document.getElementById(field('enemy-firstwin')).checked = d.player.enemyAutoWinFirstRound;

    document.getElementById(field('paired')).checked = d.pairedFight;
    document.getElementById(field('side-pick')).value = d.sideEnemy.name;
    document.getElementById(field('side-skill')).value = d.sideEnemy.skill;
    document.getElementById(field('side-staminamax')).value = d.sideEnemy.staminaMax;
    document.getElementById(field('side-fields')).style.display = d.pairedFight ? '' : 'none';
    const canTarget = !!d.encounterRules?.defeatableSide;
    document.getElementById(field('side-current')).hidden = !canTarget;
    document.getElementById(field('side-stamina')).value = d.sideEnemy.stamina ?? d.sideEnemy.staminaMax;
    const swap = document.getElementById(field('swap'));
    swap.hidden = !canTarget || !d.pairedFight;
    swap.disabled = !!d.encounterStopped || !!d.pendingLuckQueue.length || !(d.sideEnemy.stamina > 0);

    const pendingEl = document.getElementById(field('luck-prompt'));
    pendingEl.style.display = d.pendingLuckQueue.length ? '' : 'none';

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function renderSim233() {
    const overlay = document.getElementById(field('overlay'));
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { closeSim233(); return; }
    _renderAll();
  }

  function openSim233() {
    if (!_data()) {
      showAlert(t('battlesim.no_active_playthrough'));
      return;
    }
    _renderAll();
    document.getElementById(field('overlay')).classList.add('active');
  }

  function closeSim233() {
    document.getElementById(field('overlay'))?.classList.remove('active');
  }

  function setSim233Visible(visible) {
    const btn = document.getElementById(field('btn'));
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closeSim233();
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
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('battlesim233.ui.skill')}: ${e.attack ?? '?'} · ${t('battlesim233.ui.stamina')}: ${e.hp ?? '?'}</span></li>`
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

  function initSim233() {
    const overlay = document.createElement('div');
    overlay.id        = field('overlay');
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim.title')}</span>
          <button id="${field('close')}" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim233.ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${field('roll')}" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim233.btn.roll')}</button>
              </div>
              ${_numField(t('battlesim233.ui.skill'), field('player-skill'))}
              ${_numField(t('battlesim233.ui.skill_initial'), field('player-skillmax'))}
              ${_numField(t('battlesim233.ui.stamina'), field('player-stamina'))}
              ${_numField(t('battlesim233.ui.stamina_initial'), field('player-staminamax'))}
              ${_numField(t('battlesim233.ui.luck'), field('player-luck'))}
              ${_numField(t('battlesim233.ui.luck_initial'), field('player-luckmax'))}
              ${_numField(t('battlesim233.ui.atkmod'), field('player-atkmod'))}
              <div class="inv-edit-row bsim-ae-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim233.ui.provisions')}</span>
                <span id="${field('provisions-left')}" class="bsim-ae-display"></span>
                <button id="${field('provisions')}" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim233.btn.provisions_eat', { n: PROVISIONS_HEAL })}</button>
              </div>
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim233.ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim233.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${field('enemy-pick')}" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${field('enemy-pick-dropdown')}">
                  <ul id="${field('enemy-pick-dropdown')}" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim233.ui.skill'), field('enemy-skill'))}
              ${_numField(t('battlesim233.ui.stamina'), field('enemy-stamina'))}
              ${_numField(t('battlesim233.ui.stamina_max'), field('enemy-staminamax'))}
              ${_numField(t('battlesim233.ui.wound_dmg'), field('enemy-wounddmg'))}
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${field('enemy-firstwin')}" class="inv-edit-check"> ${t('battlesim233.ui.enemy_firstwin_toggle')}</label>
              </div>
              <div class="inv-edit-row">
                <label class="inv-edit-check-label"><input type="checkbox" id="${field('paired')}" class="inv-edit-check"> ${t('battlesim233.ui.paired_toggle')}</label>
              </div>
              <div id="${field('side-fields')}" style="display:none">
                <div class="inv-edit-row">
                  <span class="inv-edit-label bsim-stat-label">${t('battlesim233.ui.pick')}</span>
                  <div class="autocomplete-wrap bsim-enemy-ac">
                    <input id="${field('side-pick')}" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${field('side-pick-dropdown')}">
                    <ul id="${field('side-pick-dropdown')}" class="autocomplete-dropdown" role="listbox"></ul>
                  </div>
                </div>
                ${_numField(t('battlesim233.ui.skill'), field('side-skill'))}
                <div id="${field('side-current')}" hidden>${_numField(t('battlesim233.ui.stamina'), field('side-stamina'))}</div>
                ${_numField(t('battlesim233.ui.stamina_max'), field('side-staminamax'))}
                <button id="${field('swap')}" class="inv-edit-done" type="button" hidden>${t('battlesim233.btn.swap')}</button>
              </div>
            </div>
            <div id="${field('status')}" class="bsim-status"></div>
            <div id="${field('luck-prompt')}" class="inv-edit-row bsim-heal-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim233.btn.luck_prompt')}</span>
              <button id="${field('luck-yes')}" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim233.btn.luck_yes')}</button>
              <button id="${field('luck-no')}" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim233.btn.luck_no')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${field('round')}" class="inv-add-btn bsim-action-primary">${t('battlesim233.btn.round')}</button>
              <button id="${field('reset')}" class="inv-add-btn">${t('battlesim233.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history" open>
              <summary id="${field('history-summary')}">${t('battlesim233.history.summary', { n: 0 })}</summary>
              <div id="${field('history-list')}" class="bsim-history-list"></div>
            </details>
            <div id="${field('log')}" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = field('btn');
    btn.innerHTML     = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', openSim233);
    document.getElementById(field('close')).addEventListener('click', closeSim233);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim233(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== field('overlay')),
      open:  openSim233,
      close: closeSim233,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim233();
    });

    document.getElementById(field('swap')).addEventListener('click', () => {
      const d = _data();
      if (!d) return;
      _swapTarget(d); saveState(); _renderAll();
    });
    document.getElementById(field('round')).addEventListener('click', _runRound);
    document.getElementById(field('reset')).addEventListener('click', _resetBattle);
    document.getElementById(field('luck-yes')).addEventListener('click', _testLuck);
    document.getElementById(field('luck-no')).addEventListener('click', _skipLuck);
    document.getElementById(field('provisions')).addEventListener('click', _eatProvisions);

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
      _appendLog(d, t('battlesim233.log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial }));
      saveState();
      _renderAll();
    });

    document.getElementById(field('enemy-pick')).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemy.name = e.target.value;
      saveState();
    });

    document.getElementById(field('side-pick')).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.sideEnemy.name = e.target.value;
      saveState();
    });

    document.getElementById(field('paired')).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.pairedFight = e.target.checked;
      saveState();
      _renderInputs();
    });

    document.getElementById(field('enemy-firstwin')).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.player.enemyAutoWinFirstRound = e.target.checked;
      saveState();
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [field('player-skill')]:      ['player', 'skill'],
      [field('player-skillmax')]:   ['player', 'skillInitial'],
      [field('player-stamina')]:    ['player', 'stamina'],
      [field('player-staminamax')]: ['player', 'staminaInitial'],
      [field('player-luck')]:       ['player', 'luck'],
      [field('player-luckmax')]:    ['player', 'luckInitial'],
      [field('player-atkmod')]:     ['player', 'attackModifier'],
      [field('enemy-skill')]:       ['enemy', 'skill'],
      [field('enemy-stamina')]:        ['enemy', 'stamina'],
      [field('enemy-staminamax')]:     ['enemy', 'staminaMax'],
      [field('enemy-wounddmg')]:       ['player', 'enemyWoundDamage'],
      [field('side-stamina')]:      ['sideEnemy', 'stamina'],
      [field('side-skill')]:        ['sideEnemy', 'skill'],
      [field('side-staminamax')]:   ['sideEnemy', 'staminaMax'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      // Only attack modifiers may be negative; other fields stay non-negative.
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
    overlay.querySelectorAll('.inv-qty-input').forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      const allowNegative = input.id === field('player-atkmod');
      input.addEventListener('input', () => {
        const raw = String(input.value).replace(allowNegative ? /[^0-9-]/g : /[^0-9]/g, '');
        if (raw !== input.value) input.value = raw;
        _applyField(input.id, Number(raw) || 0);
      });
    });
    overlay.querySelectorAll('.inv-qty-btn[data-id]').forEach(btnEl => {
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
      _selectEncounter(d, enemy, _enemyList || []);
      saveState();
      _renderAll();
    });
    _setupEnemyAutocomplete(field('side-pick'), field('side-pick-dropdown'), enemy => {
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
  return { init: initSim233, render: renderSim233, setVisible: setSim233Visible };
}

export const { init, render, setVisible } = createPortalOfEvilPanel(definition);
export { init as initSim233, render as renderSim233, setVisible as setSim233Visible };
