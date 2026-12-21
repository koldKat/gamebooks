import { definition, DREAM_ENCOUNTERS, MAX_LIFE_ROLLS, TECH_ATTEMPT_COST, WEAPONS, SHIELDS, TECH_ITEMS } from './definition.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { currentPlaythrough, saveState, apiFetch, currentBookId } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

export function createLabyrinthPanel(book, readDreams) {
  const { stateKey } = book;
  const locale = book.language === 'en' ? 'en-GB' : 'bg-BG';
  const enemyFallback = book.language === 'en' ? 'the opponent' : 'противникът';
  const t = (key, values) => translate(key.replace(/^battlesim286\./, book.i18nPrefix + '.'), values);
  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({ _playerDefeated, _selectEncounter, _retreat, DREAM_ENCOUNTERS: readDreams(), stateKey, enemyFallback, ALL_PANEL_OVERLAY_IDS, MAX_LIFE_ROLLS, SHIELDS, SVG_SKULL, SVG_TROPHY, TECH_ATTEMPT_COST, TECH_ITEMS, WEAPONS, _activateTech, _advanceTarget, _allEnemiesDefeated, _appendLog, _checkField, _data, _dream3Finish, _dream3Roll, _dream3Stop, _enemyAttackOnce, _enemyList, _enemyName, _enemyNameSafe, _enemyTurn, _heal, _loadEnemyList, _loadoutAE, _notReady, _numField, _playerAttackOnce, _recordOutcome, _renderAll, _renderEffectsBadges, _renderHistory, _renderInputs, _renderLog, _renderStatus, _resetBattle, _resolveDream, _resolveExtraAttackers, _roll1d6, _roll2d6, _runRound, _setupEnemyAutocomplete, _shieldDef, _sleepAttempt, _startGroup, _syncGroup, _techButtonsHtml, _techDesc, _techName, _totalPlayerDef, _weaponIsGlove, _weaponMinHit, apiFetch, closeSim286, currentBookId, currentPlaythrough, escapeHtml, getPlayBtnRow, initSim286, openSim286, registerPanelShortcut, renderSim286, saveState, setSim286Visible, shortcutLabel, showAlert, t });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext);
  const { _playerDefeated, _selectEncounter, _retreat, _techName, _techDesc, _loadoutAE, _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _startGroup, _syncGroup, _allEnemiesDefeated, _advanceTarget, _enemyTurn, _weaponMinHit, _weaponIsGlove, _shieldDef, _totalPlayerDef, _playerAttackOnce, _enemyAttackOnce, _resolveExtraAttackers, _runRound, _heal, _resetBattle, _activateTech, _sleepAttempt, _resolveDream, _dream3Finish, _dream3Roll, _dream3Stop } = createCombat(simulatorContext);
  // END SIMULATOR WIRING
  // Battle Simulator (В лабиринта на времето, book 286)
  // Weapon damage = max(0,2d6-minHit), with glove/tech bonuses; shields reduce incoming damage.


  // Book rule: initial life roll (2d6×4) plus up to 2 rerolls, 3 throws total per run.

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // Weapons: [key,label,minHit,energyCost]. Glove hits add +5 even at minHit and cost no AE.
  // Custom weapon cost is entered manually.

  // Shields: [key,negative defense reduction,energyCost]; labels come from translations.

  // Tech attempts cost 3 HP and require 2d6>=6; failed attempts still consume a use.
  // Revive instead costs 15 HP and rewinds the battle once.

  // A troubled-sleep result (2-5 on 2d6) triggers a second roll selecting dreams 2-12.
  // Dream 9 is instant death; dream 11 loses 5 life.

  // Require both starting rolls before combat, healing, sleep, or tech use.

  // Only weapon and shield count toward AE; glove and tech are separate gifts.

  // Escape free-text names in HTML logs; store history names raw and escape once when rendered.

  // Store extra defense as a positive stepper value; negate it when adding shield/armour protection.

  // Damage is max(0, roll-minHit), plus glove bonus (+5; upgraded boss +10) and pending tech.
  // Consume one-shot tech on the first successful hit.

  // Extra identical attackers share enemy stats but roll independently; override their log labels.

  // Each surviving extra attacker strikes independently; only the tracked enemy pool is woundable.

  // Keep lifetime outcomes: admin totals require the full history.

  // Player attacks first unless the encounter's enemyFirst flag reverses the order.

  // Heal only outside combat, once per battle cycle as the simulator's episode proxy.

  // ── Tech gadgets ─────────────────────────────────────────────────────────────

  // ── Sleep / dream table ──────────────────────────────────────────────────────

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderHistory() {
    const d = _data();
    const summaryEl = document.getElementById(`${stateKey}-history-summary`);
    const listEl    = document.getElementById(`${stateKey}-history-list`);
    if (!d || !summaryEl || !listEl) return;
    const hist = d.history;
    summaryEl.textContent = t('battlesim286.history.summary', { n: hist.length });
    if (!hist.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim286.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = hist.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim286.history.won') : t('battlesim286.history.lost');
      const date   = new Date(h.ts).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${t('battlesim286.ui.lp_short')} ${h.playerLife}/${h.playerLifeMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = document.getElementById(`${stateKey}-log`);
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(`${stateKey}-status`);
    if (!d || !el) return;
    const notReady = _notReady(d);
    if (notReady)                el.innerHTML = t('battlesim286.status.not_ready');
    else if (_playerDefeated(d)) el.innerHTML = `${SVG_SKULL} ${t(d.player.life > 0 ? 'battlesim286.status.defeated' : 'battlesim286.status.fallen')}`;
    else if (_allEnemiesDefeated(d)) el.innerHTML = `${SVG_TROPHY} ${t('battlesim286.status.victory')}`;
    else                         el.innerHTML = '';
    const over = notReady || _playerDefeated(d) || _allEnemiesDefeated(d);
    const retreat = document.getElementById(`${stateKey}-retreat`);
    retreat.hidden = !d.enemy.encounter?.retreat;
    retreat.disabled = over || !d.roundsThisBattle || !!d.dream3;
    document.getElementById(`${stateKey}-round`).disabled = over || !!d.dream3;
    // Recovery rules 1+3: no healing mid-fight, and only once per battle-cycle.
    const midFight = d.roundsThisBattle > 0 && !over;
    document.getElementById(`${stateKey}-heal`).disabled = notReady || d.player.life <= 0 || midFight || d.healUsedThisBattle || !!d.dream3;
    // "Не можеш да спиш, докато си нападнат" - same mid-fight block as healing.
    document.getElementById(`${stateKey}-sleep`).disabled = notReady || d.player.life <= 0 || midFight || !!d.dream3;
    document.getElementById(`${stateKey}-reset`).disabled = !!d.dream3;
    document.getElementById(`${stateKey}-dream3`).style.display = d.dream3 ? '' : 'none';
    document.getElementById(`${stateKey}-dream3-total`).textContent = t('battlesim286.dream3.total', { total: d.dream3?.total || 0 });
    document.getElementById(`${stateKey}-dream3-stop`).disabled = !d.dream3?.total;
    _renderEffectsBadges(d);
  }

  function _renderEffectsBadges(d) {
    const el = document.getElementById(`${stateKey}-effects`);
    if (!el) return;
    const badges = [];
    if (d.enemy.encounter?.note) badges.push(d.enemy.encounter.note);
    if (d.effects.tempShield)   badges.push(t('battlesim286.badge.temp_shield'));
    if (d.effects.doubleAttack) badges.push(t('battlesim286.badge.double_attack'));
    if (d.effects.pendingBonus > 0) badges.push(t('battlesim286.badge.pending_bonus', { n: d.effects.pendingBonus }));
    if (d.effects.enemyStun > 0) badges.push(t('battlesim286.badge.enemy_stun', { n: d.effects.enemyStun }));
    el.textContent = badges.join(' · ');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    document.getElementById(`${stateKey}-player-life`).value    = Math.min(d.player.life, d.player.lifeMax);
    document.getElementById(`${stateKey}-player-lifemax`).value = d.player.lifeMax;
    document.getElementById(`${stateKey}-enemy-first`).checked  = d.player.enemyFirst;
    const lifeRollBtn = document.getElementById(`${stateKey}-life-roll`);
    lifeRollBtn.disabled   = d.lifeRollCount >= MAX_LIFE_ROLLS;
    lifeRollBtn.textContent = t('battlesim286.btn.life_roll', { count: d.lifeRollCount, max: MAX_LIFE_ROLLS });
    const aeRollBtn = document.getElementById(`${stateKey}-ae-roll`);
    aeRollBtn.disabled   = d.aeRolled;
    aeRollBtn.textContent = d.aeRolled ? t('battlesim286.btn.ae_rolled') : t('battlesim286.btn.ae_roll');
    document.getElementById(`${stateKey}-weapon`).value  = d.player.weaponKey;
    document.getElementById(`${stateKey}-shield`).value  = d.player.shieldKey;
    const customRow = document.getElementById(`${stateKey}-custom-minhit-row`);
    if (customRow) customRow.style.display = d.player.weaponKey === 'custom' ? 'flex' : 'none';
    document.getElementById(`${stateKey}-custom-minhit`).value = d.player.customMinHit;
    const customAeRow = document.getElementById(`${stateKey}-custom-ae-row`);
    if (customAeRow) customAeRow.style.display = d.player.weaponKey === 'custom' ? 'flex' : 'none';
    document.getElementById(`${stateKey}-custom-ae`).value = d.player.customAeCost;
    const gloveBonusRow = document.getElementById(`${stateKey}-glove-bonus-row`);
    if (gloveBonusRow) gloveBonusRow.style.display = _weaponIsGlove(d) ? 'flex' : 'none';
    document.getElementById(`${stateKey}-glove-bonus`).value = d.player.gloveBonus;
    document.getElementById(`${stateKey}-extra-def`).value = d.player.extraDef;
    const aeSpent = _loadoutAE(d);
    const aeEl = document.getElementById(`${stateKey}-ae-display`);
    if (aeEl) {
      aeEl.textContent = t('battlesim286.ui.ae_display', { spent: aeSpent, max: d.player.aeMax });
      aeEl.classList.toggle('bsim-ae-over', aeSpent > d.player.aeMax);
    }

    document.getElementById(`${stateKey}-enemy-pick`).value    = d.enemy.name;
    document.getElementById(`${stateKey}-enemy-hp`).value      = d.enemy.hp;
    document.getElementById(`${stateKey}-enemy-hpmax`).value   = d.enemy.hpMax;
    document.getElementById(`${stateKey}-enemy-minhit`).value  = d.enemy.minHit;
    document.getElementById(`${stateKey}-enemy-fixeddmg`).value = d.enemy.fixedDamage;
    document.getElementById(`${stateKey}-enemy-extra`).value    = d.enemy.extraAttackers;
    document.getElementById(`${stateKey}-enemy-extra`).disabled = !!d.enemy.encounter?.count || (!!d.group && d.roundsThisBattle > 0);
    const target = document.getElementById(`${stateKey}-target`);
    target.closest('.inv-edit-row').style.display = d.group?.hp.length > 1 ? '' : 'none';
    target.innerHTML = d.group ? d.group.hp.map((hp, i) => `<option value="${i}" ${hp <= 0 ? 'disabled' : ''}>${escapeHtml(t('battlesim286.ui.group_member', { n: i + 1 }))}: ${i === d.group.target ? d.enemy.hp : hp}/${d.enemy.hpMax}</option>`).join('') : '';
    target.value = String(d.group?.target || 0);
    target.disabled = !!d.dream3 || d.player.life <= 0;

    document.getElementById(`${stateKey}-tech-list`).innerHTML = _techButtonsHtml(d);
    _renderStatus(); // also renders the effects badges, as its last step
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function renderSim286() {
    const overlay = document.getElementById(`${stateKey}-overlay`);
    if (!overlay || !overlay.classList.contains('active')) return;
    if (!_data()) { closeSim286(); return; }
    _renderAll();
  }

  function openSim286() {
    if (!_data()) {
      showAlert(t('battlesim.no_active_playthrough'));
      return;
    }
    _enemyList = null;
    _renderAll();
    document.getElementById(`${stateKey}-overlay`).classList.add('active');
  }

  function closeSim286() {
    document.getElementById(`${stateKey}-overlay`)?.classList.remove('active');
  }

  function setSim286Visible(visible) {
    const btn = document.getElementById(`${stateKey}-btn`);
    if (btn) btn.style.display = visible ? '' : 'none';
    if (!visible) closeSim286();
  }

  // Enemy autocomplete stores minimum-hit thresholds in attack.

  let _enemyList = null;
  async function _loadEnemyList() {
    if (_enemyList) return _enemyList;
    try {
      const res = await apiFetch(`/api/books/${book.id}/enemies`);
      _enemyList = res.ok ? await res.json() : [];
    } catch (_) {
      _enemyList = [];
    }
    return _enemyList;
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
        `<li role="option" id="${stateKey}-enemy-pick-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('battlesim286.ui.ac_life')}:${e.hp ?? '?'} ${t('battlesim286.ui.ac_minhit')}:${e.attack ?? '?'}</span></li>`
      ).join('');
      activeIdx = -1;
      dropdown.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }

    function select(enemy) {
      const d = _data();
      if (!d || !enemy || d.dream3) return;
      input.value = enemy.name;
      _selectEncounter(d, enemy);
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

  function initSim286() {
    const overlay = document.createElement('div');
    overlay.id        = `${stateKey}-overlay`;
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim286.ui.title')}</span>
          <button id="${stateKey}-close" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim286.ui.you')}</div>
              ${_numField(t('battlesim286.ui.life'), `${stateKey}-player-life`)}
              ${_numField(t('battlesim286.ui.life_max'), `${stateKey}-player-lifemax`)}
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${stateKey}-life-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim286.btn.life_roll_static')}</button>
              </div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim286.ui.weapon')}</span>
                <select id="${stateKey}-weapon" class="inv-edit-input bsim-select">
                  ${WEAPONS.map(w => `<option value="${w[0]}">${escapeHtml(t(`battlesim286.weapon.${w[0]}`))}${w[2] != null ? ` (${w[2]} ${t('battlesim286.ui.au_short')})` : ''}</option>`).join('')}
                </select>
              </div>
              <div id="${stateKey}-custom-minhit-row" class="inv-edit-row" style="display:none">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim286.ui.custom_minhit')}</span>
                <div class="inv-qty-wrap">
                  <button class="inv-qty-btn" data-id="${stateKey}-custom-minhit" data-delta="-1">−</button>
                  <input id="${stateKey}-custom-minhit" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric">
                  <button class="inv-qty-btn" data-id="${stateKey}-custom-minhit" data-delta="1">+</button>
                </div>
              </div>
              <div id="${stateKey}-custom-ae-row" class="inv-edit-row" style="display:none">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim286.ui.custom_ae')}</span>
                <div class="inv-qty-wrap">
                  <button class="inv-qty-btn" data-id="${stateKey}-custom-ae" data-delta="-1">−</button>
                  <input id="${stateKey}-custom-ae" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric">
                  <button class="inv-qty-btn" data-id="${stateKey}-custom-ae" data-delta="1">+</button>
                </div>
              </div>
              <div id="${stateKey}-glove-bonus-row" class="inv-edit-row" style="display:none">
                <span class="inv-edit-label bsim-stat-label" data-tooltip="${t('battlesim286.ui.glove_bonus_tooltip')}">${t('battlesim286.ui.glove_bonus')}</span>
                <div class="inv-qty-wrap">
                  <button class="inv-qty-btn" data-id="${stateKey}-glove-bonus" data-delta="-1">−</button>
                  <input id="${stateKey}-glove-bonus" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric">
                  <button class="inv-qty-btn" data-id="${stateKey}-glove-bonus" data-delta="1">+</button>
                </div>
              </div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label" data-tooltip="${t('battlesim286.ui.extra_def_tooltip')}">${t('battlesim286.ui.extra_def')}</span>
                <div class="inv-qty-wrap">
                  <button class="inv-qty-btn" data-id="${stateKey}-extra-def" data-delta="-1">−</button>
                  <input id="${stateKey}-extra-def" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric">
                  <button class="inv-qty-btn" data-id="${stateKey}-extra-def" data-delta="1">+</button>
                </div>
              </div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim286.ui.shield')}</span>
                <select id="${stateKey}-shield" class="inv-edit-input bsim-select">
                  ${SHIELDS.map(s => `<option value="${s[0]}">${escapeHtml(t(`battlesim286.shield.${s[0]}`))}${s[2] ? ` (${s[2]} ${t('battlesim286.ui.au_short')})` : ''}</option>`).join('')}
                </select>
              </div>
              <div class="inv-edit-row bsim-ae-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim286.ui.charge')}</span>
                <span id="${stateKey}-ae-display" class="bsim-ae-display"></span>
                <button id="${stateKey}-ae-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim286.btn.ae_roll')}</button>
              </div>
              ${_checkField(t('battlesim286.ui.enemy_first'), `${stateKey}-enemy-first`, t('battlesim286.ui.enemy_first_note'))}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim286.ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim286.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                  <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim286.ui.life'), `${stateKey}-enemy-hp`)}
              ${_numField(t('battlesim286.ui.life_max'), `${stateKey}-enemy-hpmax`)}
              ${_numField(t('battlesim286.ui.enemy_minhit'), `${stateKey}-enemy-minhit`)}
              ${_numField(t('battlesim286.ui.enemy_fixeddmg'), `${stateKey}-enemy-fixeddmg`)}
              ${_numField(t('battlesim286.ui.enemy_extra'), `${stateKey}-enemy-extra`)}
              <label class="inv-edit-row"><span class="inv-edit-label bsim-stat-label">${t('battlesim286.ui.target')}</span><select id="${stateKey}-target" class="inv-edit-input"></select></label>
            </div>
            <details class="bsim-history" open>
              <summary>${t('battlesim286.ui.tech_arsenal')}</summary>
              <div id="${stateKey}-tech-list" class="bsim-tech-list"></div>
            </details>
            <div id="${stateKey}-effects" class="bsim-effects"></div>
            <div id="${stateKey}-status" class="bsim-status"></div>
            <div id="${stateKey}-dream3" class="inv-edit-row" style="display:none">
              <span id="${stateKey}-dream3-total" class="inv-edit-label"></span>
              <button id="${stateKey}-dream3-roll" class="inv-edit-done" type="button">${t('battlesim286.dream3.continue')}</button>
              <button id="${stateKey}-dream3-stop" class="inv-edit-done" type="button">${t('battlesim286.dream3.stop')}</button>
            </div>
            <div class="inv-edit-row bsim-heal-row bsim-recovery-row">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim286.ui.heal')}</span>
              <div class="inv-qty-wrap">
                <button class="inv-qty-btn" data-id="${stateKey}-heal-amount" data-delta="-1" data-min="1">−</button>
                <input id="${stateKey}-heal-amount" class="inv-edit-input inv-qty-input" type="text" inputmode="numeric" value="10">
                <button class="inv-qty-btn" data-id="${stateKey}-heal-amount" data-delta="1" data-min="1">+</button>
              </div>
              <button id="${stateKey}-heal-roll" class="inv-edit-done bsim-heal-btn" type="button" data-tooltip="${t('battlesim286.ui.heal_roll_tooltip')}">${t('battlesim286.btn.heal_roll')}</button>
              <button id="${stateKey}-heal" class="inv-edit-done bsim-heal-btn">${t('battlesim286.btn.heal')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${t('battlesim286.btn.round')}</button>
              <button id="${stateKey}-retreat" class="inv-add-btn" hidden>${t('battlesim286.btn.retreat')}</button>
              <button id="${stateKey}-sleep" class="inv-add-btn">${t('battlesim286.btn.sleep')}</button>
              <button id="${stateKey}-reset" class="inv-add-btn">${t('battlesim286.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history">
              <summary id="${stateKey}-history-summary">${t('battlesim286.history.summary', { n: 0 })}</summary>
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

    btn.addEventListener('click', openSim286);
    document.getElementById(`${stateKey}-close`).addEventListener('click', closeSim286);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) closeSim286(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${stateKey}-overlay`),
      open:  openSim286,
      close: closeSim286,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closeSim286();
    });

    document.getElementById(`${stateKey}-round`).addEventListener('click', _runRound);
    document.getElementById(`${stateKey}-retreat`).addEventListener('click', _retreat);
    document.getElementById(`${stateKey}-sleep`).addEventListener('click', _sleepAttempt);
    document.getElementById(`${stateKey}-reset`).addEventListener('click', _resetBattle);
    document.getElementById(`${stateKey}-dream3-roll`).addEventListener('click', _dream3Roll);
    document.getElementById(`${stateKey}-dream3-stop`).addEventListener('click', _dream3Stop);
    document.getElementById(`${stateKey}-target`).addEventListener('change', e => {
      const d = _data(), index = Number(e.target.value);
      if (!d?.group || d.dream3 || !Number.isInteger(index) || !(d.group.hp[index] > 0)) return;
      _syncGroup(d);
      d.group.target = index;
      d.enemy.hp = d.group.hp[index];
      saveState();
      _renderAll();
    });
    document.getElementById(`${stateKey}-heal`).addEventListener('click', () => {
      const amount = Number(document.getElementById(`${stateKey}-heal-amount`).value) || 0;
      _heal(amount);
    });
    // Roll 2d6 into the healing amount field.
    document.getElementById(`${stateKey}-heal-roll`).addEventListener('click', () => {
      document.getElementById(`${stateKey}-heal-amount`).value = _roll2d6();
    });

    document.getElementById(`${stateKey}-tech-list`).addEventListener('click', e => {
      const btnEl = e.target.closest('.bsim-tech-btn');
      if (btnEl) _activateTech(btnEl.dataset.tech);
    });

    // Plain numeric steppers (life/lifeMax/customMinHit/enemy fields/heal amount)
    const FIELD_MAP = {
      [`${stateKey}-player-life`]:     ['player', 'life'],
      [`${stateKey}-player-lifemax`]:  ['player', 'lifeMax'],
      [`${stateKey}-custom-minhit`]:   ['player', 'customMinHit'],
      [`${stateKey}-custom-ae`]:       ['player', 'customAeCost'],
      [`${stateKey}-glove-bonus`]:     ['player', 'gloveBonus'],
      [`${stateKey}-extra-def`]:       ['player', 'extraDef'],
      [`${stateKey}-enemy-hp`]:        ['enemy', 'hp'],
      [`${stateKey}-enemy-hpmax`]:     ['enemy', 'hpMax'],
      [`${stateKey}-enemy-minhit`]:    ['enemy', 'minHit'],
      [`${stateKey}-enemy-fixeddmg`]:  ['enemy', 'fixedDamage'],
      [`${stateKey}-enemy-extra`]:     ['enemy', 'extraAttackers'],
    };
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      if (d.dream3 || (id === `${stateKey}-enemy-extra` && (d.enemy.encounter?.count || (d.group && d.roundsThisBattle > 0)))) return;
      val = Math.max(0, val);
      if (id === `${stateKey}-enemy-extra` && d.groupRules) val = Math.min(20, val);
      if (id === `${stateKey}-player-life`) val = Math.min(val, d.player.lifeMax);
      d[map[0]][map[1]] = val;
      if (id === `${stateKey}-player-lifemax`) d.player.life = Math.min(d.player.life, val);
      // Manual HP correction updates the starting snapshot used by revive.
      if (id === `${stateKey}-enemy-hp` || id === `${stateKey}-enemy-hpmax`) d.battleStart.enemyHp = d.enemy.hp;
      if (d.groupRules && d.roundsThisBattle === 0 && [`${stateKey}-enemy-extra`, `${stateKey}-enemy-hpmax`].includes(id)) _startGroup(d);
      if (id === `${stateKey}-enemy-hp`) _syncGroup(d);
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
        if (!input) return;
        const min = Number(btnEl.dataset.min) || 0;
        if (FIELD_MAP[btnEl.dataset.id]) {
          const next = Math.max(min, (Number(input.value) || 0) + Number(btnEl.dataset.delta));
          _applyField(btnEl.dataset.id, next);
        } else {
          const next = Math.max(min, (Number(input.value) || 0) + Number(btnEl.dataset.delta));
          input.value = next;
        }
      });
    });
    document.getElementById(`${stateKey}-heal-amount`).addEventListener('input', e => {
      const raw = String(e.target.value).replace(/[^0-9]/g, '');
      if (raw !== e.target.value) e.target.value = raw;
    });

    document.getElementById(`${stateKey}-weapon`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      const prevKey = d.player.weaponKey;
      d.player.weaponKey = e.target.value;
      const needed = _loadoutAE(d);
      if (needed > d.player.aeMax) {
        d.player.weaponKey = prevKey;
        e.target.value = prevKey;
        showAlert(t('battlesim286.alert.insufficient_ae', { needed, have: d.player.aeMax }));
        return;
      }
      saveState();
      _renderInputs();
    });
    document.getElementById(`${stateKey}-shield`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      const prevKey = d.player.shieldKey;
      d.player.shieldKey = e.target.value;
      const needed = _loadoutAE(d);
      if (needed > d.player.aeMax) {
        d.player.shieldKey = prevKey;
        e.target.value = prevKey;
        showAlert(t('battlesim286.alert.insufficient_ae', { needed, have: d.player.aeMax }));
        return;
      }
      saveState();
      _renderInputs();
    });
    // Starting AE is a one-shot roll; only life permits rerolls.
    document.getElementById(`${stateKey}-ae-roll`).addEventListener('click', () => {
      const d = _data();
      if (!d || d.aeRolled) return;
      d.player.aeMax = _roll2d6() * 10;
      d.aeRolled = true;
      saveState();
      _renderInputs();
    });
    // "Можеш да опиташ още два пъти и да избереш най-добрия резултат. Но не
    // повече." - starting life allows the initial roll plus 2 rerolls, 3 total.
    document.getElementById(`${stateKey}-life-roll`).addEventListener('click', () => {
      const d = _data();
      if (!d || d.lifeRollCount >= MAX_LIFE_ROLLS) return;
      const rolled = _roll2d6() * 4;
      d.player.lifeMax = rolled;
      d.player.life = rolled;
      d.lifeRollCount++;
      saveState();
      _renderInputs();
    });
    document.getElementById(`${stateKey}-enemy-first`).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.player.enemyFirst = e.target.checked;
      saveState();
    });
    document.getElementById(`${stateKey}-enemy-pick`).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      if (!d.roundsThisBattle && d.enemy.name !== e.target.value) delete d.enemy.encounter;
      d.enemy.name = e.target.value;
      saveState();
    });

    _setupEnemyAutocomplete();
  }

  function _techButtonsHtml(d) {

    // Block gadgets after resolution except the revive, which has its own alive/unused guard.
    // Require starting life/AE rolls for both.
    const notReady = _notReady(d);
    const prohibited = d.enemy.encounter?.noTech || d.enemy.encounter?.oneAttempt || d.enemy.encounter?.dreamLion;
    const battleOver = notReady || _playerDefeated(d) || _allEnemiesDefeated(d) || !!d.dream3;
    return TECH_ITEMS.map(item => {
      const s = d.tech[item.key];
      const depleted = prohibited || (item.kind === 'revive'
        ? (s.usesLeft <= 0 || notReady || d.player.life <= 0 || !!d.dream3)
        : (s.usesLeft <= 0 || battleOver));
      const label = item.kind === 'revive'
        ? t('battlesim286.ui.tech_revive_label', { name: _techName(item.key), cost: item.cost })
        : (item.charged && s.activated ? t('battlesim286.ui.tech_fire_label', { name: _techName(item.key) }) : t('battlesim286.ui.tech_activate_label', { name: _techName(item.key) }));
      return `<div class="bsim-tech-row${depleted ? ' bsim-tech-row--depleted' : ''}">
        <div class="bsim-tech-name">${escapeHtml(_techName(item.key))}</div>
        <div class="bsim-tech-desc">${escapeHtml(_techDesc(item.key))}</div>
        <div class="bsim-tech-footer">
          <button class="inv-edit-done bsim-tech-btn" data-tech="${item.key}" ${depleted ? 'disabled' : ''}>${escapeHtml(label)}</button>
          <span class="bsim-tech-uses">${s.usesLeft}/${item.maxUses}</span>
        </div>
      </div>`;
    }).join('');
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

  function _checkField(label, id, note) {

    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <input id="${id}" type="checkbox" class="inv-edit-check">
        <label for="${id}" class="inv-edit-check-label">${escapeHtml(note)}</label>
      </div>`;
  }
  return { init: initSim286, render: renderSim286, setVisible: setSim286Visible };
}

const originalPanel = createLabyrinthPanel(definition, () => DREAM_ENCOUNTERS);
export const initSim286 = originalPanel.init;
export const renderSim286 = originalPanel.render;
export const setSim286Visible = originalPanel.setVisible;
export { initSim286 as init, renderSim286 as render, setSim286Visible as setVisible };
