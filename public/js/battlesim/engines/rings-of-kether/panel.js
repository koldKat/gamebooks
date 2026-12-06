import { MODES, MAX_ENERGY_TABLETS, MAX_SMART_MISSILES, ENERGY_TABLET_RESTORE, DEFAULT_MISSILE_DAMAGE } from './config.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { createEffects } from './effects.js';


// Battle Simulator (The Rings of Kether, book 211)
  // Hand-to-hand uses opposed rolls; blaster and ship combat use independent threshold checks.

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

export function createKetherPanel(definition) {
  const prefix = 'sim' + definition.id;
  const t = (key, params) => translate(
    key.startsWith('battlesim211.') ? definition.i18nPrefix + key.slice('battlesim211'.length) : key,
    params
  );
  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({
    DEFAULT_MISSILE_DAMAGE, ENERGY_TABLET_RESTORE, MAX_ENERGY_TABLETS, MAX_SMART_MISSILES,
    MODES, SVG_SKULL, SVG_TROPHY, _activeSide, _appendLog, _checkOutcome, _data,
    _foeName, _foeNameSafe, _isDefeated, _notReady, _recordOutcome, _renderAll,
    _roll1d6, _roll2d6, _selfMaxHp, currentPlaythrough, escapeHtml, saveState, t,
  });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext, definition.stateKey);
  const { _roll2d6, _roll1d6, _activeSide, _selfMaxHp, _isDefeated, _startShipFight, _foeName, _foeNameSafe, _runRound, _checkOutcome, _fireMissile, _resetBattle } = createCombat(simulatorContext);
  const { _useEnergyTablet, _useGrenade } = createEffects(simulatorContext);
  // END SIMULATOR WIRING

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // Effectively "always destroys" for a normal ship - only the Asteroid
  // Defences fight (sec 312) needs this dialed down to 2.

  // Map fields by combat pool; hand-to-hand uses opposed rolls rather than blaster/ship resolution.

  // Reset from staminaInitial/shieldsInitial, not the generic mapping's attack-stat maximum.

  // ── Combat ───────────────────────────────────────────────────────────────────

  // A missile replaces the normal turn; its damage remains editable for encounter exceptions.

  // Reset only the current mode's pool, preserving unrelated ship/person damage.

  // ── Energy Tablets ───────────────────────────────────────────────────────────

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(`${prefix}-status`);
    if (!d || !el) return;
    const notReady = _notReady(d);
    const side = _activeSide(d);
    const hasFoe = side.foes.length > 0;
    const selfDefeated = _isDefeated(d, side.self, side.selfHp);
    const foeDefeated = hasFoe && !side.livingFoes.length;
    const combatStarted = d[side.roundsKey] > 0 && !selfDefeated && !foeDefeated;
    if (notReady)                                el.innerHTML = t('battlesim211.status.not_ready');
    else if (selfDefeated)                       el.innerHTML = t('battlesim211.status.fallen', { skull: SVG_SKULL });
    else if (foeDefeated)                        el.innerHTML = t('battlesim211.status.victory', { trophy: SVG_TROPHY });
    else                                          el.innerHTML = '';
    const over = notReady || selfDefeated || foeDefeated || !hasFoe;
    document.getElementById(`${prefix}-round`).disabled = over;
    document.getElementById(`${prefix}-missile`).disabled = notReady || d.mode !== 'ship' || d.ship.smartMissiles <= 0 || over;
    document.getElementById(`${prefix}-missile-row`).style.display = d.mode === 'ship' ? '' : 'none';
    document.getElementById(`${prefix}-energy`).disabled =
      notReady || d.player.energyTabletsLeft <= 0 || d.player.stamina <= 0 || d.player.stamina >= d.player.staminaInitial;
    document.getElementById(`${prefix}-automatic-row`).style.display = d.mode === 'blaster' ? '' : 'none';
    document.getElementById(`${prefix}-grenade-row`).style.display = d.mode !== 'ship' ? '' : 'none';
    document.getElementById(`${prefix}-automatic`).checked = !!d.automaticBlaster;
    const grenade = document.getElementById(`${prefix}-grenade`);
    grenade.checked = !!d.grenade;
    grenade.disabled = !!d.grenadeSpent;
    document.getElementById(`${prefix}-throw-grenade`).disabled = over || !d.grenade || !!d.grenadeSpent;
    for (const id of ['enemy-pick', 'enemy-skill', 'enemy-stamina', 'enemy-staminamax',
      'enemyship-pick', 'enemyship-ws', 'enemyship-shields', 'enemyship-shieldsmax', 'missile-dmg']) {
      document.getElementById(`${prefix}-${id}`).disabled = combatStarted;
    }
    renderTargets(d, side, over);
  }

  function populateTargets(select, d, side, candidates, preferred) {
    const entries = candidates.map(foe => {
      const name = _foeName(d, foe);
      return [side.foes.indexOf(foe), `${name} · ${foe[side.foeHp]}/${foe[side.foeHpMax]}`];
    });
    const signature = JSON.stringify(entries);
    if (signature !== select.dataset.options) {
      select.replaceChildren(...entries.map(([value, name]) => new Option(name, String(value))));
      select.dataset.options = signature;
    }
    if (candidates.includes(preferred)) select.value = String(side.foes.indexOf(preferred));
  }

  function renderTargets(d, side, over) {
    const group = side.foes.length > 1;
    const target = document.getElementById(`${prefix}-primary-target`);
    const missileTarget = document.getElementById(`${prefix}-missile-target`);
    const showTarget = group && d.mode !== 'handtohand';
    const showMissile = group && d.mode === 'ship';
    target.parentElement.style.display = showTarget ? '' : 'none';
    missileTarget.parentElement.style.display = showMissile ? '' : 'none';
    if (showTarget) populateTargets(target, d, side, side.livingFoes, side.foe);
    if (showMissile) {
      const candidates = side.livingFoes.length === 1 ? side.livingFoes : side.livingFoes.filter(foe => foe !== side.foe);
      populateTargets(missileTarget, d, side, candidates, side.foes[d.missileTarget]);
    }
    target.disabled = over;
    missileTarget.disabled = over || !d.ship.smartMissiles;
    document.getElementById(`${prefix}-missile`).textContent = t(
      showMissile && side.livingFoes.length > 1 ? 'battlesim211.btn.combined_round' : 'battlesim211.btn.fire_missile'
    );
    const roster = document.getElementById(`${prefix}-active-group`);
    roster.hidden = !group;
    if (group) roster.textContent = side.foes.map(foe => `${_foeName(d, foe)}: ${foe[side.foeHp]}/${foe[side.foeHpMax]}`).join(' · ');
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(`${prefix}-history-summary`);
    const listEl = document.getElementById(`${prefix}-history-list`);
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('battlesim211.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim211.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim211.history.won') : t('battlesim211.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${h.statLabel} ${h.statValue}/${h.statMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = document.getElementById(`${prefix}-log`);
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    document.getElementById(`${prefix}-player-skill`).value      = d.player.skill;
    document.getElementById(`${prefix}-player-skillmax`).value   = d.player.skillInitial;
    document.getElementById(`${prefix}-player-stamina`).value    = Math.min(d.player.stamina, d.player.staminaInitial);
    document.getElementById(`${prefix}-player-staminamax`).value = d.player.staminaInitial;
    document.getElementById(`${prefix}-player-luck`).value       = d.player.luck;
    document.getElementById(`${prefix}-player-luckmax`).value    = d.player.luckInitial;
    document.getElementById(`${prefix}-player-money`).value      = d.player.money;

    document.getElementById(`${prefix}-ship-ws`).value       = d.ship.weaponsStrength;
    document.getElementById(`${prefix}-ship-wsmax`).value    = d.ship.weaponsStrengthInitial;
    document.getElementById(`${prefix}-ship-shields`).value  = Math.min(d.ship.shields, d.ship.shieldsInitial);
    document.getElementById(`${prefix}-ship-shieldsmax`).value = d.ship.shieldsInitial;

    const rollBtn = document.getElementById(`${prefix}-roll`);
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('battlesim211.btn.rolled') : t('battlesim211.btn.roll');

    document.getElementById(`${prefix}-energy-left`).textContent = `${d.player.energyTabletsLeft}/${MAX_ENERGY_TABLETS}`;
    document.getElementById(`${prefix}-missiles-left`).textContent = `${d.ship.smartMissiles}/${MAX_SMART_MISSILES}`;
    document.getElementById(`${prefix}-missile-dmg`).value = d.missileDamage;

    document.getElementById(`${prefix}-mode`).value = d.mode;

    document.getElementById(`${prefix}-enemy-pick`).value       = d.enemy.name;
    document.getElementById(`${prefix}-enemy-skill`).value      = d.enemy.skill;
    document.getElementById(`${prefix}-enemy-stamina`).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    document.getElementById(`${prefix}-enemy-staminamax`).value = d.enemy.staminaMax;

    document.getElementById(`${prefix}-enemyship-pick`).value        = d.enemyShip.name;
    document.getElementById(`${prefix}-enemyship-ws`).value          = d.enemyShip.weaponsStrength;
    document.getElementById(`${prefix}-enemyship-shields`).value     = Math.min(d.enemyShip.shields, d.enemyShip.shieldsMax);
    document.getElementById(`${prefix}-enemyship-shieldsmax`).value  = d.enemyShip.shieldsMax;

    document.getElementById(`${prefix}-person-fields`).style.display = d.mode === 'ship' ? 'none' : '';
    document.getElementById(`${prefix}-ship-fields`).style.display   = d.mode === 'ship' ? '' : 'none';

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function renderSim() {
    const overlay = document.getElementById(`${prefix}-overlay`);
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { closeSim(); return; }
    _renderAll();
  }

  function openSim() {
    if (!_data()) {
      showAlert(t('battlesim.no_active_playthrough'));
      return;
    }
    _renderAll();
    document.getElementById(`${prefix}-overlay`).classList.add('active');
  }

  function closeSim() {
    document.getElementById(`${prefix}-overlay`)?.classList.remove('active');
  }

  function setSimVisible(visible) {
    const btn = document.getElementById(`${prefix}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closeSim();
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

  function _setupEnemyAutocomplete(inputId, dropdownId, ship) {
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
      const roster = _enemyList || [];
      const typed = roster.filter(enemy => enemy.stats?.kether);
      const list = typed.length ? typed.filter(enemy => (enemy.stats.kether.mode === 'ship') === ship) : roster;
      const ql = q.trim().toLowerCase();
      matches = ql ? list.filter(e => e.name.toLowerCase().includes(ql)) : list;
      if (!matches.length) { closeDropdown(); return; }
      const attack = t(ship ? 'battlesim211.ui.weapons_strength' : 'battlesim211.ui.skill');
      const health = t(ship ? 'battlesim211.ui.shields' : 'battlesim211.ui.stamina');
      dropdown.innerHTML = matches.map((enemy, index) => {
        const stats = enemy.stats?.kether;
        const summary = stats?.members?.length > 1
          ? stats.members.map(member => `${member.attack}/${member.hp}`).join(' · ')
          : `${attack}: ${enemy.attack ?? '?'} · ${health}: ${enemy.hp ?? '?'}`;
        return `<li role="option" id="${dropdownId}-opt-${index}" data-idx="${index}">${escapeHtml(enemy.name)}<span class="ac-sub">${escapeHtml(summary)}</span></li>`;
      }).join('');
      activeIdx = -1;
      dropdown.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }

    function select(enemy) {
      if (!enemy || input.disabled) return;
      input.value = enemy.name;
      applyEncounter(enemy, ship);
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

  function applyEncounter(enemy, ship) {
    const d = _data();
    if (!d) return;
    const stats = enemy.stats?.kether;
    const members = stats?.members?.length ? stats.members : [enemy];
    if (ship) {
      const ships = members.map(({ name, attack, hp }) =>
        ({ name, weaponsStrength: attack ?? 0, shields: hp ?? 0, shieldsMax: hp ?? 0 }));
      [d.enemyShip, ...d.shipGroup] = ships;
      d.shipTarget = 0;
      d.missileTarget = 1;
      d.missileDamage = stats?.missileDamage ?? DEFAULT_MISSILE_DAMAGE;
      d.mode = 'ship';
      _startShipFight(d);
    } else {
      const opponents = members.map(({ name, attack, hp, blasterDamage }) =>
        ({ name, skill: attack ?? 0, stamina: hp ?? 0, staminaMax: hp ?? 0, blasterDamage }));
      [d.enemy, ...d.personGroup] = opponents;
      d.personTarget = 0;
      d.roundsPerson = 0;
      d.personDamageTemporary = !!stats?.temporaryDamage;
      d.personTemporaryDamage = 0;
      d.mode = stats?.mode ?? (d.mode === 'ship' ? 'handtohand' : d.mode);
    }
    saveState();
    _renderAll();
  }

  // ── Init ──────────────────────────────────────────────────────────────────────

  function initSim() {
    const overlay = document.createElement('div');
    overlay.id        = `${prefix}-overlay`;
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim.title')}</span>
          <button id="${prefix}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="inv-edit-row">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim211.ui.combat_type')}</span>
              <select id="${prefix}-mode" class="inv-edit-input bsim-select">
                ${MODES.map(m => `<option value="${m[0]}">${escapeHtml(t(m[1]))}</option>`).join('')}
              </select>
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim211.ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${prefix}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim211.btn.roll')}</button>
              </div>
              <div id="${prefix}-person-fields">
                ${_numField(t('battlesim211.ui.skill'), `${prefix}-player-skill`)}
                ${_numField(t('battlesim211.ui.skill_initial'), `${prefix}-player-skillmax`)}
                ${_numField(t('battlesim211.ui.stamina'), `${prefix}-player-stamina`)}
                ${_numField(t('battlesim211.ui.stamina_initial'), `${prefix}-player-staminamax`)}
                <div class="inv-edit-row bsim-ae-row">
                  <span class="inv-edit-label bsim-stat-label">${t('battlesim211.ui.energy_tablets')}</span>
                  <span id="${prefix}-energy-left" class="bsim-ae-display"></span>
                  <button id="${prefix}-energy" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim211.btn.energy_take', { n: ENERGY_TABLET_RESTORE, stamina: t('battlesim211.ui.stamina') })}</button>
                </div>
                <label id="${prefix}-automatic-row" class="inv-edit-row">
                  <input id="${prefix}-automatic" type="checkbox">
                  <span>${t('battlesim211.ui.automatic_blaster')}</span>
                </label>
                <div id="${prefix}-grenade-row" class="inv-edit-row">
                  <label>
                    <input id="${prefix}-grenade" type="checkbox">
                    <span>${t('battlesim211.ui.grenade')}</span>
                  </label>
                  <button id="${prefix}-throw-grenade" class="inv-edit-done" type="button">${t('battlesim211.btn.grenade')}</button>
                </div>
              </div>
              <div id="${prefix}-ship-fields" style="display:none">
                ${_numField(t('battlesim211.ui.weapons_strength'), `${prefix}-ship-ws`)}
                ${_numField(t('battlesim211.ui.weapons_strength_initial'), `${prefix}-ship-wsmax`)}
                ${_numField(t('battlesim211.ui.shields'), `${prefix}-ship-shields`)}
                ${_numField(t('battlesim211.ui.shields_initial'), `${prefix}-ship-shieldsmax`)}
                <div class="inv-edit-row bsim-ae-row">
                  <span class="inv-edit-label bsim-stat-label">${t('battlesim211.ui.smart_missiles')}</span>
                  <span id="${prefix}-missiles-left" class="bsim-ae-display"></span>
                </div>
                ${_numField(t('battlesim211.ui.missile_dmg'), `${prefix}-missile-dmg`)}
              </div>
              ${_numField(t('battlesim211.ui.luck'), `${prefix}-player-luck`)}
              ${_numField(t('battlesim211.ui.luck_initial'), `${prefix}-player-luckmax`)}
              ${_numField(t('battlesim211.ui.money'), `${prefix}-player-money`)}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim211.ui.enemy_blaster')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim211.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${prefix}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${prefix}-enemy-pick-dropdown">
                  <ul id="${prefix}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim211.ui.skill'), `${prefix}-enemy-skill`)}
              ${_numField(t('battlesim211.ui.stamina'), `${prefix}-enemy-stamina`)}
              ${_numField(t('battlesim211.ui.stamina_max'), `${prefix}-enemy-staminamax`)}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim211.ui.enemy_ship')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim211.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${prefix}-enemyship-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${prefix}-enemyship-pick-dropdown">
                  <ul id="${prefix}-enemyship-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim211.ui.weapons_strength'), `${prefix}-enemyship-ws`)}
              ${_numField(t('battlesim211.ui.shields'), `${prefix}-enemyship-shields`)}
              ${_numField(t('battlesim211.ui.shields_max'), `${prefix}-enemyship-shieldsmax`)}
            </div>
            <div id="${prefix}-status" class="bsim-status"></div>
            <p id="${prefix}-active-group" hidden></p>
            <label class="inv-edit-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim211.ui.target')}</span>
              <select id="${prefix}-primary-target" class="inv-edit-input bsim-select"></select>
            </label>
            <label class="inv-edit-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim211.ui.missile_target')}</span>
              <select id="${prefix}-missile-target" class="inv-edit-input bsim-select"></select>
            </label>
            <div class="inv-modal-ftr">
              <button id="${prefix}-round" class="inv-add-btn bsim-action-primary">${t('battlesim211.btn.round')}</button>
              <div id="${prefix}-missile-row" style="display:none">
                <button id="${prefix}-missile" class="inv-add-btn">${t('battlesim211.btn.fire_missile')}</button>
              </div>
              <button id="${prefix}-reset" class="inv-add-btn">${t('battlesim211.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history" open>
              <summary id="${prefix}-history-summary">${t('battlesim211.history.summary', { n: 0 })}</summary>
              <div id="${prefix}-history-list" class="bsim-history-list"></div>
            </details>
            <div id="${prefix}-log" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = `${prefix}-btn`;
    btn.innerHTML     = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', openSim);
    document.getElementById(`${prefix}-close`).addEventListener('click', closeSim);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${prefix}-overlay`),
      open:  openSim,
      close: closeSim,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim();
    });

    document.getElementById(`${prefix}-round`).addEventListener('click', () => _runRound());
    document.getElementById(`${prefix}-missile`).addEventListener('click', () => {
      const d = _data();
      if (!d) return;
      if (_activeSide(d).foes.length <= 1) _fireMissile();
      else _runRound(Number(document.getElementById(`${prefix}-missile-target`).value));
    });
    document.getElementById(`${prefix}-primary-target`).addEventListener('change', event => {
      const d = _data();
      if (!d) return;
      d[_activeSide(d).targetKey] = Number(event.target.value);
      saveState();
      _renderStatus();
    });
    document.getElementById(`${prefix}-missile-target`).addEventListener('change', event => {
      const d = _data();
      if (!d) return;
      d.missileTarget = Number(event.target.value);
      saveState();
    });
    document.getElementById(`${prefix}-reset`).addEventListener('click', _resetBattle);
    document.getElementById(`${prefix}-energy`).addEventListener('click', _useEnergyTablet);
    document.getElementById(`${prefix}-throw-grenade`).addEventListener('click', _useGrenade);
    for (const [id, key] of [['automatic', 'automaticBlaster'], ['grenade', 'grenade']]) {
      document.getElementById(`${prefix}-${id}`).addEventListener('change', event => {
        const d = _data();
        if (!d) return;
        d[key] = event.target.checked;
        saveState();
        _renderStatus();
      });
    }

    document.getElementById(`${prefix}-mode`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.mode = e.target.value;
      saveState();
      _renderAll();
    });

    document.getElementById(`${prefix}-roll`).addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.skillInitial   = _roll1d6() + 6;
      d.player.staminaInitial = _roll2d6() + 12;
      d.player.luckInitial    = _roll1d6() + 6;
      d.player.skill   = d.player.skillInitial;
      d.player.stamina = d.player.staminaInitial;
      d.player.luck    = d.player.luckInitial;
      d.ship.weaponsStrengthInitial = _roll1d6() + 6;
      d.ship.shieldsInitial         = _roll1d6();
      d.ship.weaponsStrength = d.ship.weaponsStrengthInitial;
      d.ship.shields         = d.ship.shieldsInitial;
      _startShipFight(d);
      d.rolled = true;
      _appendLog(d, t('battlesim211.log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial, ws: d.ship.weaponsStrengthInitial, shields: d.ship.shieldsInitial }));
      saveState();
      _renderAll();
    });

    document.getElementById(`${prefix}-enemy-pick`).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemy.name = e.target.value;
      saveState();
    });
    document.getElementById(`${prefix}-enemyship-pick`).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemyShip.name = e.target.value;
      saveState();
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [`${prefix}-player-skill`]:      ['player', 'skill'],
      [`${prefix}-player-skillmax`]:   ['player', 'skillInitial'],
      [`${prefix}-player-stamina`]:    ['player', 'stamina'],
      [`${prefix}-player-staminamax`]: ['player', 'staminaInitial'],
      [`${prefix}-player-luck`]:       ['player', 'luck'],
      [`${prefix}-player-luckmax`]:    ['player', 'luckInitial'],
      [`${prefix}-player-money`]:      ['player', 'money'],
      [`${prefix}-ship-ws`]:           ['ship', 'weaponsStrength'],
      [`${prefix}-ship-wsmax`]:        ['ship', 'weaponsStrengthInitial'],
      [`${prefix}-ship-shields`]:      ['ship', 'shields'],
      [`${prefix}-ship-shieldsmax`]:   ['ship', 'shieldsInitial'],
      [`${prefix}-missile-dmg`]:       ['root', 'missileDamage'],
      [`${prefix}-enemy-skill`]:       ['enemy', 'skill'],
      [`${prefix}-enemy-stamina`]:     ['enemy', 'stamina'],
      [`${prefix}-enemy-staminamax`]:  ['enemy', 'staminaMax'],
      [`${prefix}-enemyship-ws`]:          ['enemyShip', 'weaponsStrength'],
      [`${prefix}-enemyship-shields`]:     ['enemyShip', 'shields'],
      [`${prefix}-enemyship-shieldsmax`]:  ['enemyShip', 'shieldsMax'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map || document.getElementById(id)?.disabled) return;
      val = Math.max(0, val);
      if (id === `${prefix}-missile-dmg`) val = Math.max(1, val);
      if (id === `${prefix}-player-skill`) val = Math.min(val, d.player.skillInitial);
      if (id === `${prefix}-player-stamina`) val = Math.min(val, d.player.staminaInitial);
      if (id === `${prefix}-player-luck`) val = Math.min(val, d.player.luckInitial);
      if (id === `${prefix}-ship-ws`) val = Math.min(val, d.ship.weaponsStrengthInitial);
      if (id === `${prefix}-ship-shields`) val = Math.min(val, d.ship.shieldsInitial);
      if (id === `${prefix}-enemy-stamina`) val = Math.min(val, d.enemy.staminaMax);
      if (id === `${prefix}-enemyship-shields`) val = Math.min(val, d.enemyShip.shieldsMax);
      if (map[0] === 'root') d[map[1]] = val;
      else d[map[0]][map[1]] = val;
      if (id === `${prefix}-player-skillmax`) d.player.skill = Math.min(d.player.skill, val);
      if (id === `${prefix}-player-staminamax`) d.player.stamina = Math.min(d.player.stamina, val);
      if (id === `${prefix}-player-luckmax`) d.player.luck = Math.min(d.player.luck, val);
      if (id === `${prefix}-ship-wsmax`) d.ship.weaponsStrength = Math.min(d.ship.weaponsStrength, val);
      if (id === `${prefix}-ship-shieldsmax`) d.ship.shields = Math.min(d.ship.shields, val);
      if (id === `${prefix}-enemy-staminamax`) d.enemy.stamina = Math.min(d.enemy.stamina, val);
      if (id === `${prefix}-enemyship-shieldsmax`) d.enemyShip.shields = Math.min(d.enemyShip.shields, val);
      saveState();
      _renderInputs();
    }
    overlay.querySelectorAll(`.inv-qty-input[id^="${prefix}-"]`).forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      input.addEventListener('input', () => {
        const raw = String(input.value).replace(/[^0-9]/g, '');
        if (raw !== input.value) input.value = raw;
        _applyField(input.id, Number(raw) || 0);
      });
    });
    overlay.querySelectorAll(`.inv-qty-btn[data-id^="${prefix}-"]`).forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const input = document.getElementById(btnEl.dataset.id);
        if (!input || !FIELD_MAP[btnEl.dataset.id]) return;
        const next = Math.max(0, (Number(input.value) || 0) + Number(btnEl.dataset.delta));
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete(`${prefix}-enemy-pick`, `${prefix}-enemy-pick-dropdown`, false);
    _setupEnemyAutocomplete(`${prefix}-enemyship-pick`, `${prefix}-enemyship-pick-dropdown`, true);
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


  return { init: initSim, render: renderSim, setVisible: setSimVisible };
}
