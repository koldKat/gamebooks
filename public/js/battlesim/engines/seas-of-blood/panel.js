import { MODES, ESCAPE_CREW_COST } from './config.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

export function createSeasOfBloodPanel(definition) {
  const prefix = definition.stateKey;
  const id = suffix => `${prefix}-${suffix}`;
  const t = (key, params) => translate(
    key.startsWith('battlesim212.') ? `${definition.i18nPrefix}.${key.slice('battlesim212.'.length)}` : key,
    params
  );

  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({ stateKey: definition.stateKey, ALL_PANEL_OVERLAY_IDS, ESCAPE_CREW_COST, MODES, SVG_SKULL, SVG_TROPHY, _activeSide, _appendLog, _checkOutcome, _data, _enemyList, _escape, _foeName, _foeNameSafe, _loadEnemyList, _notReady, _numField, _recordOutcome, _renderAll, _renderHistory, _renderInputs, _renderLog, _renderStatus, _resetBattle, _roll1d6, _roll2d6, _runRound, _selfMaxHp, _setupEnemyAutocomplete, apiFetch, close, currentPlaythrough, escapeHtml, getPlayBtnRow, init, open, registerPanelShortcut, render, saveState, setVisible, shortcutLabel, showAlert, t });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext);
  const { _roll2d6, _roll1d6, _activeSide, _selfMaxHp, _foeName, _foeNameSafe, _encounter, _selectEncounter, _canEscape, _runRound, _checkOutcome, _escape, _resetBattle } = createCombat(simulatorContext);
  // END SIMULATOR WIRING
  // Battle Simulator (Seas of Blood, book 212)
  // Opposed 2d6+attack with separate individual/crew pools; ties miss, wounds cost 2.
  // Crew escape costs 2 strength; LUCK is narrative-only.


  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // Which pool _runRound() reads/writes, based on the current mode - keeps
  // round resolution mode-agnostic since both modes share one procedure.

  // ── Combat ───────────────────────────────────────────────────────────────────

  // Escaping large-scale combat costs 2 CREW STRENGTH; individual combat has no escape equivalent.

  // Reset only the current pool, preserving unrelated damage.

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d  = _data();
    const el = document.getElementById(id('status'));
    if (!d || !el) return;
    const notReady = _notReady(d);
    const side = _activeSide(d);
    const hasFoe = side.foe[side.foeHpMax] > 0;
    const encounter = _encounter(d);
    if (notReady)                                el.innerHTML = t('battlesim212.status.not_ready');
    else if (encounter?.outcome === 'escaped')    el.textContent = t('battlesim212.status.escaped');
    else if (encounter?.outcome === 'loss' || side.self[side.selfHp] <= 0) el.innerHTML = t('battlesim212.status.fallen', { skull: SVG_SKULL });
    else if (encounter?.outcome === 'win' || (hasFoe && side.foe[side.foeHp] <= 0)) el.innerHTML = t('battlesim212.status.victory', { trophy: SVG_TROPHY });
    else                                          el.innerHTML = '';
    const over = notReady || !hasFoe || !!encounter?.outcome || side.self[side.selfHp] <= 0 || side.foe[side.foeHp] <= 0;
    document.getElementById(id('round')).disabled  = over;
    document.getElementById(id('escape')).disabled = !_canEscape(d);
    document.getElementById(id('escape-row')).style.display = d.mode === 'crew' ? '' : 'none';
    document.getElementById(id('staff-row')).style.display  = d.mode === 'person' ? '' : 'none';
    const battleLocked = !!encounter && d[side.roundsKey] > 0 && !encounter.outcome;
    document.getElementById(id(d.mode === 'person' ? 'enemy-pick' : 'enemycrew-pick')).disabled = battleLocked;
  }

  function _historyEnemyLabel(name) {
    for (const [, key] of MODES) {
      const suffix = ` (${key})`;
      if (name.endsWith(suffix)) return name.slice(0, -suffix.length) + ` (${t(key)})`;
    }
    return name;
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = document.getElementById(id('history-summary'));
    const listEl = document.getElementById(id('history-list'));
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('battlesim212.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim212.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim212.history.won') : t('battlesim212.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(_historyEnemyLabel(h.enemy))} - ${result}</span>
        <span class="bsim-history-meta">${escapeHtml(t(h.statLabel === 'STRENGTH' ? 'battlesim212.ui.strength' : 'battlesim212.ui.stamina'))} ${h.statValue}/${h.statMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = document.getElementById(id('log'));
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    document.getElementById(id('mode')).value = d.mode;

    document.getElementById(id('player-skill')).value      = d.player.skill;
    document.getElementById(id('player-skillmax')).value   = d.player.skillInitial;
    document.getElementById(id('player-stamina')).value    = Math.min(d.player.stamina, d.player.staminaInitial);
    document.getElementById(id('player-staminamax')).value = d.player.staminaInitial;
    document.getElementById(id('player-luck')).value       = d.player.luck;
    document.getElementById(id('player-luckmax')).value    = d.player.luckInitial;
    document.getElementById(id('player-gold')).value       = d.player.gold;
    document.getElementById(id('staff')).checked           = d.player.hasStaff;
    document.getElementById(id('sword')).checked = !!d.player.hasSword;

    document.getElementById(id('crew-strike')).value          = d.crew.strike;
    document.getElementById(id('crew-strikemax')).value       = d.crew.strikeInitial;
    document.getElementById(id('crew-strength')).value        = Math.min(d.crew.strength, d.crew.strengthInitial);
    document.getElementById(id('crew-strengthmax')).value     = d.crew.strengthInitial;

    document.getElementById(id('enemy-pick')).value       = d.enemyPerson.name;
    document.getElementById(id('enemy-skill')).value      = d.enemyPerson.skill;
    document.getElementById(id('enemy-stamina')).value    = Math.min(d.enemyPerson.stamina, d.enemyPerson.staminaMax);
    document.getElementById(id('enemy-staminamax')).value = d.enemyPerson.staminaMax;

    document.getElementById(id('enemycrew-pick')).value        = d.enemyCrew.name;
    document.getElementById(id('enemycrew-strike')).value      = d.enemyCrew.strike;
    document.getElementById(id('enemycrew-strength')).value    = Math.min(d.enemyCrew.strength, d.enemyCrew.strengthMax);
    document.getElementById(id('enemycrew-strengthmax')).value = d.enemyCrew.strengthMax;

    document.getElementById(id('person-fields')).style.display = d.mode === 'crew' ? 'none' : '';
    document.getElementById(id('crew-fields')).style.display   = d.mode === 'crew' ? '' : 'none';
    document.getElementById(id('enemy-fields')).style.display      = d.mode === 'crew' ? 'none' : '';
    document.getElementById(id('enemycrew-fields')).style.display  = d.mode === 'crew' ? '' : 'none';

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function render() {
    const overlay = document.getElementById(id('overlay'));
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
    document.getElementById(id('overlay')).classList.add('active');
  }

  function close() {
    document.getElementById(id('overlay'))?.classList.remove('active');
  }

  function setVisible(visible) {
    const btn = document.getElementById(id('btn'));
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

  function _setupEnemyAutocomplete(inputId, dropdownId, mode) {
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
      const list = (_enemyList || []).filter(enemy => {
        const preset = enemy.stats?.seas;
        return !preset || (preset.mode === mode && preset.order === 0);
      });
      const ql = q.trim().toLowerCase();
      const matchName = enemy => enemy.stats?.seas?.label || enemy.name;
      matches = ql ? list.filter(e => matchName(e).toLowerCase().includes(ql) || e.name.toLowerCase().includes(ql)) : list;
      if (!matches.length) { closeDropdown(); return; }
      dropdown.innerHTML = matches.map((e, i) =>
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(matchName(e))}<span class="ac-sub">${escapeHtml(t(mode === 'crew' ? 'battlesim212.ui.strike' : 'battlesim212.ui.skill'))} ${e.attack ?? '?'} · ${escapeHtml(t(mode === 'crew' ? 'battlesim212.ui.strength' : 'battlesim212.ui.stamina'))} ${e.hp ?? '?'}</span></li>`
      ).join('');
      activeIdx = -1;
      dropdown.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
      input.removeAttribute('aria-activedescendant');
    }

    function select(enemy) {
      const d = _data();
      if (!enemy || !d || input.disabled) return;
      const metadata = enemy.stats?.seas;
      const group = metadata ? _enemyList.filter(row => row.stats?.seas?.section === metadata.section)
        .sort((a, b) => a.stats.seas.order - b.stats.seas.order) : [enemy];
      _selectEncounter(d, mode, group.map(row => ({ name: row.name, attack: row.attack, hp: row.hp })), metadata);
      saveState();
      _renderAll();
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
    overlay.id        = id('overlay');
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
              <span class="inv-edit-label bsim-stat-label">${t('battlesim212.ui.combat_type')}</span>
              <select id="${prefix}-mode" class="inv-edit-input bsim-select">
                ${MODES.map(m => `<option value="${m[0]}">${escapeHtml(t(m[1]))}</option>`).join('')}
              </select>
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim212.ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${prefix}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim212.btn.roll')}</button>
              </div>
              <div id="${prefix}-person-fields">
                ${_numField(t('battlesim212.ui.skill'), id('player-skill'))}
                ${_numField(t('battlesim212.ui.skill_initial'), id('player-skillmax'))}
                ${_numField(t('battlesim212.ui.stamina'), id('player-stamina'))}
                ${_numField(t('battlesim212.ui.stamina_initial'), id('player-staminamax'))}
                <div id="${prefix}-staff-row" class="bsim-tech-footer">
                  <label class="inv-edit-check-label"><input type="checkbox" id="${prefix}-staff" class="inv-edit-check"> ${t('battlesim212.ui.staff_held')}</label>
                  <label class="inv-edit-check-label"><input type="checkbox" id="${prefix}-sword" class="inv-edit-check"> ${t('battlesim212.ui.sword_held')}</label>
                </div>
              </div>
              <div id="${prefix}-crew-fields" style="display:none">
                ${_numField(t('battlesim212.ui.crew_strike'), id('crew-strike'))}
                ${_numField(t('battlesim212.ui.crew_strike_initial'), id('crew-strikemax'))}
                ${_numField(t('battlesim212.ui.crew_strength'), id('crew-strength'))}
                ${_numField(t('battlesim212.ui.crew_strength_initial'), id('crew-strengthmax'))}
              </div>
              ${_numField(t('battlesim212.ui.luck'), id('player-luck'))}
              ${_numField(t('battlesim212.ui.luck_initial'), id('player-luckmax'))}
              ${_numField(t('battlesim212.ui.gold'), id('player-gold'))}
            </div>
            <div id="${prefix}-enemy-fields" class="bsim-side">
              <div class="bsim-side-title">${t('battlesim212.ui.enemy_individual')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim212.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${prefix}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${prefix}-enemy-pick-dropdown">
                  <ul id="${prefix}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim212.ui.skill'), id('enemy-skill'))}
              ${_numField(t('battlesim212.ui.stamina'), id('enemy-stamina'))}
              ${_numField(t('battlesim212.ui.stamina_max'), id('enemy-staminamax'))}
            </div>
            <div id="${prefix}-enemycrew-fields" class="bsim-side" style="display:none">
              <div class="bsim-side-title">${t('battlesim212.ui.enemy_crew')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim212.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${prefix}-enemycrew-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${prefix}-enemycrew-pick-dropdown">
                  <ul id="${prefix}-enemycrew-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim212.ui.strike'), id('enemycrew-strike'))}
              ${_numField(t('battlesim212.ui.strength'), id('enemycrew-strength'))}
              ${_numField(t('battlesim212.ui.strength_max'), id('enemycrew-strengthmax'))}
            </div>
            <div id="${prefix}-status" class="bsim-status"></div>
            <div class="inv-modal-ftr">
              <button id="${prefix}-round" class="inv-add-btn bsim-action-primary">${t('battlesim212.btn.round')}</button>
              <div id="${prefix}-escape-row" style="display:none">
                <button id="${prefix}-escape" class="inv-add-btn">${t('battlesim212.btn.escape', { n: ESCAPE_CREW_COST, strength: t('battlesim212.ui.crew_strength') })}</button>
              </div>
              <button id="${prefix}-reset" class="inv-add-btn">${t('battlesim212.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history" open>
              <summary id="${prefix}-history-summary">${t('battlesim212.history.summary', { n: 0 })}</summary>
              <div id="${prefix}-history-list" class="bsim-history-list"></div>
            </details>
            <div id="${prefix}-log" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = id('btn');
    btn.innerHTML     = shortcutLabel(t('battlesim.title'));
    btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn);

    btn.addEventListener('click', open);
    document.getElementById(id('close')).addEventListener('click', close);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) close(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(overlayId => overlayId !== overlay.id),
      open:  open,
      close: close,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) close();
    });

    document.getElementById(id('round')).addEventListener('click', _runRound);
    document.getElementById(id('escape')).addEventListener('click', _escape);
    document.getElementById(id('reset')).addEventListener('click', _resetBattle);

    document.getElementById(id('mode')).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.mode = e.target.value;
      saveState();
      _renderAll();
    });

    document.getElementById(id('staff')).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.player.hasStaff = e.target.checked;
      if (d.player.hasStaff && d.player.hasSword) {
        d.player.hasSword = false;
        document.getElementById(id('sword')).checked = false;
      }
      saveState();
    });

    document.getElementById(id('sword')).addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.player.hasSword = e.target.checked;
      if (d.player.hasSword && d.player.hasStaff) {
        d.player.hasStaff = false;
        document.getElementById(id('staff')).checked = false;
      }
      saveState();
    });

    document.getElementById(id('roll')).addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.skillInitial   = _roll1d6() + 6;
      d.player.staminaInitial = _roll2d6() + 12;
      d.player.luckInitial    = _roll1d6() + 6;
      d.player.skill   = d.player.skillInitial;
      d.player.stamina = d.player.staminaInitial;
      d.player.luck    = d.player.luckInitial;
      d.crew.strikeInitial   = _roll1d6() + 6;
      d.crew.strengthInitial = _roll2d6() + 6;
      d.crew.strike   = d.crew.strikeInitial;
      d.crew.strength = d.crew.strengthInitial;
      d.rolled = true;
      _appendLog(d, t('battlesim212.log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial, crewStrike: d.crew.strikeInitial, crewStrength: d.crew.strengthInitial }));
      saveState();
      _renderAll();
    });

    document.getElementById(id('enemy-pick')).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemyPerson.name = e.target.value;
      if (d.encounterPerson) d.encounterPerson = null;
      saveState();
    });
    document.getElementById(id('enemycrew-pick')).addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemyCrew.name = e.target.value;
      if (d.encounterCrew) d.encounterCrew = null;
      saveState();
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [id('player-skill')]:      ['player', 'skill'],
      [id('player-skillmax')]:   ['player', 'skillInitial'],
      [id('player-stamina')]:    ['player', 'stamina'],
      [id('player-staminamax')]: ['player', 'staminaInitial'],
      [id('player-luck')]:       ['player', 'luck'],
      [id('player-luckmax')]:    ['player', 'luckInitial'],
      [id('player-gold')]:       ['player', 'gold'],
      [id('crew-strike')]:          ['crew', 'strike'],
      [id('crew-strikemax')]:       ['crew', 'strikeInitial'],
      [id('crew-strength')]:        ['crew', 'strength'],
      [id('crew-strengthmax')]:     ['crew', 'strengthInitial'],
      [id('enemy-skill')]:       ['enemyPerson', 'skill'],
      [id('enemy-stamina')]:     ['enemyPerson', 'stamina'],
      [id('enemy-staminamax')]:  ['enemyPerson', 'staminaMax'],
      [id('enemycrew-strike')]:          ['enemyCrew', 'strike'],
      [id('enemycrew-strength')]:        ['enemyCrew', 'strength'],
      [id('enemycrew-strengthmax')]:     ['enemyCrew', 'strengthMax'],
    };
    function _applyField(fieldId, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[fieldId];
      if (!map) return;
      val = Math.max(0, val);
      if (fieldId === id('player-skill')) val = Math.min(val, d.player.skillInitial);
      if (fieldId === id('player-stamina')) val = Math.min(val, d.player.staminaInitial);
      if (fieldId === id('player-luck')) val = Math.min(val, d.player.luckInitial);
      if (fieldId === id('crew-strike')) val = Math.min(val, d.crew.strikeInitial);
      if (fieldId === id('crew-strength')) val = Math.min(val, d.crew.strengthInitial);
      if (fieldId === id('enemy-stamina')) val = Math.min(val, d.enemyPerson.staminaMax);
      if (fieldId === id('enemycrew-strength')) val = Math.min(val, d.enemyCrew.strengthMax);
      d[map[0]][map[1]] = val;
      if (fieldId === id('player-skillmax')) d.player.skill = Math.min(d.player.skill, val);
      if (fieldId === id('player-staminamax')) d.player.stamina = Math.min(d.player.stamina, val);
      if (fieldId === id('player-luckmax')) d.player.luck = Math.min(d.player.luck, val);
      if (fieldId === id('crew-strikemax')) d.crew.strike = Math.min(d.crew.strike, val);
      if (fieldId === id('crew-strengthmax')) d.crew.strength = Math.min(d.crew.strength, val);
      if (fieldId === id('enemy-staminamax')) d.enemyPerson.stamina = Math.min(d.enemyPerson.stamina, val);
      if (fieldId === id('enemycrew-strengthmax')) d.enemyCrew.strength = Math.min(d.enemyCrew.strength, val);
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

    _setupEnemyAutocomplete(id('enemy-pick'), id('enemy-pick-dropdown'), 'person');
    _setupEnemyAutocomplete(id('enemycrew-pick'), id('enemycrew-pick-dropdown'), 'crew');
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

  return { init, render, setVisible };
}
