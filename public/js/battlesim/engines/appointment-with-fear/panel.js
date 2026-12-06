import { createState } from './state.js';
import { createCombat } from './combat.js';
import { createEffects } from './effects.js';
import { currentPlaythrough, saveState, apiFetch, currentBookId } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";
import { HERO_POINT_PENALTY, SUPER_POWERS, SUPER_POWER_STAMINA_COST } from './config.js';

export function createFearPanel(definition, { FEAR_RULES, loadRoster }) {
  const id = name => `sim${definition.id}-${name}`;
  const element = name => document.getElementById(id(name));
  const activeRun = () => currentBookId === definition.id ? currentPlaythrough() : null;
  const t = (key, values) => translate(key.replace(/^battlesim213(?=\.)/, definition.i18nPrefix), values);

  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({
    definition, FEAR_RULES, HERO_POINT_PENALTY, SUPER_POWER_STAMINA_COST, SVG_SKULL, SVG_TROPHY,
    _appendLog, _data, _enemyName, _enemyNameSafe, _notReady, _recordOutcome, _renderAll,
    _resolveRoundEnd, _roll1d6, _roll2d6, currentPlaythrough: activeRun, escapeHtml,
    saveState, showAlert, t,
  });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext);
  const { _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _resetEncounterKnobs, _resetEncounterProgress,
    _runRound, _resolveRoundEnd, _captureEnemy, _finishEnemy, _continueAttacking,
    _testLuck, _skipLuck, _resetBattle, _attemptEnergyBlast } = createCombat(simulatorContext);
  const { _usePsiPower } = createEffects(simulatorContext);
  // END SIMULATOR WIRING

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  function _renderStatus() {
    const d  = _data();
    const el = element('status');
    if (!d || !el) return;
    const notReady = _notReady(d);
    const hasEnemy = d.enemy.staminaMax > 0;
    if (notReady)                              el.innerHTML = t('battlesim213.status.not_ready');
    else if (d.player.stamina <= 0)            el.innerHTML = t('battlesim213.status.fallen', { skull: SVG_SKULL });
    else if (d.handoff)                        el.textContent = t('battlesim213.status.handoff');
    else if (hasEnemy && d.enemy.stamina <= 0 && !d.pendingSurrender) el.innerHTML = t('battlesim213.status.victory', { trophy: SVG_TROPHY });
    else                                        el.innerHTML = '';
    const over = notReady || d.handoff || d.player.stamina <= 0 || (hasEnemy && d.enemy.stamina <= 0 && !d.pendingSurrender);
    element('round').disabled = over || !!d.pendingLuckQueue.length || d.pendingSurrender;
    element('luck-yes').disabled = notReady || !d.pendingLuckQueue.length || d.player.luck <= 0;
    element('luck-no').disabled  = notReady || !d.pendingLuckQueue.length;
    element('psi-use').disabled =
      notReady || d.handoff || d.encounter?.powersDisabled || (d.roundsThisBattle > 0 && d.player.stamina > 0 && d.enemy.stamina > 0);
    element('eblast-use').disabled =
      over || d.encounter?.powersDisabled || d.roundsThisBattle > 0 || !hasEnemy || !!d.pendingLuckQueue.length || d.pendingSurrender;
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = element('history-summary');
    const listEl = element('history-list');
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('battlesim213.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim213.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim213.history.won') : t('battlesim213.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${t('battlesim213.ui.stamina')} ${h.playerStamina}/${h.playerStaminaMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = element('log');
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function _renderInputs() {
    const d = _data();
    if (!d) return;

    element('player-skill').value      = d.player.skill;
    element('player-skillmax').value   = d.player.skillInitial;
    element('player-stamina').value    = Math.min(d.player.stamina, d.player.staminaInitial);
    element('player-staminamax').value = d.player.staminaInitial;
    element('player-luck').value       = d.player.luck;
    element('player-luckmax').value    = d.player.luckInitial;
    element('player-atkmod').value     = d.player.attackModifier;
    element('player-hero').value       = d.player.heroPoints;

    const rollBtn = element('roll');
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('battlesim213.btn.rolled') : t('battlesim213.btn.roll');

    const powerSel = element('power');
    powerSel.value = d.player.superPower;
    powerSel.disabled = d.rolled;
    element('psi-row').style.display    = d.player.superPower === 'psi'         ? '' : 'none';
    element('eblast-row').style.display = d.player.superPower === 'energyblast'  ? '' : 'none';

    element('enemy-pick').value       = d.enemy.name;
    element('enemy-skill').value      = d.enemy.skill;
    element('enemy-stamina').value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    element('enemy-staminamax').value = d.enemy.staminaMax;
    element('enemy-wounddmg').value   = d.player.enemyWoundDamage;
    element('enemy-roundlimit').value = d.player.forceLossAfterRounds;
    const note = element('encounter-note');
    note.textContent = d.encounter?.note || '';
    note.hidden = !note.textContent;

    const pendingLuckEl = element('luck-prompt');
    pendingLuckEl.style.display = d.pendingLuckQueue.length ? '' : 'none';
    const pendingSurrEl = element('surrender-prompt');
    pendingSurrEl.style.display = d.pendingSurrender ? '' : 'none';

    _renderStatus();
  }

  function _renderAll() {
    _renderInputs();
    _renderLog();
    _renderHistory();
  }

  function render() {
    const overlay = element('overlay');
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
    element('overlay').classList.add('active');
  }

  function close() {
    element('overlay')?.classList.remove('active');
  }

  function setVisible(visible) {
    const btn = element('btn');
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
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('battlesim213.ui.skill')} ${e.attack ?? '?'} · ${t('battlesim213.ui.stamina')} ${e.hp ?? '?'}</span></li>`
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
    if (element('overlay')) return;
    const overlay = document.createElement('div');
    overlay.id        = id('overlay');
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim.title')}</span>
          <button id="${id('close')}" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim213.ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${id('roll')}" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim213.btn.roll')}</button>
              </div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim213.ui.super_power')}</span>
                <select id="${id('power')}" class="inv-edit-input bsim-select">
                  ${SUPER_POWERS.map(p => `<option value="${p[0]}">${escapeHtml(t(p[1]))}</option>`).join('')}
                </select>
              </div>
              ${_numField(t('battlesim213.ui.skill'), id('player-skill'))}
              ${_numField(t('battlesim213.ui.skill_initial'), id('player-skillmax'))}
              ${_numField(t('battlesim213.ui.stamina'), id('player-stamina'))}
              ${_numField(t('battlesim213.ui.stamina_initial'), id('player-staminamax'))}
              ${_numField(t('battlesim213.ui.luck'), id('player-luck'))}
              ${_numField(t('battlesim213.ui.luck_initial'), id('player-luckmax'))}
              ${_numField(t('battlesim213.ui.atkmod'), id('player-atkmod'))}
              ${_numField(t('battlesim213.ui.hero_points'), id('player-hero'))}
              <div id="${id('psi-row')}" class="inv-edit-row bsim-ae-row" style="display:none">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim213.ui.psi_power')}</span>
                <button id="${id('psi-use')}" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim213.btn.psi_use', { n: SUPER_POWER_STAMINA_COST, stamina: t('battlesim213.ui.stamina') })}</button>
              </div>
              <div id="${id('eblast-row')}" class="inv-edit-row bsim-ae-row" style="display:none">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim213.ui.energy_blast')}</span>
                <button id="${id('eblast-use')}" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim213.btn.eblast_attempt', { n: SUPER_POWER_STAMINA_COST, stamina: t('battlesim213.ui.stamina') })}</button>
              </div>
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim213.ui.enemy')}</div>
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim213.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${id('enemy-pick')}" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${id('enemy-pick-dropdown')}">
                  <ul id="${id('enemy-pick-dropdown')}" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim213.ui.skill'), id('enemy-skill'))}
              ${_numField(t('battlesim213.ui.stamina'), id('enemy-stamina'))}
              ${_numField(t('battlesim213.ui.stamina_max'), id('enemy-staminamax'))}
              ${_numField(t('battlesim213.ui.wound_dmg'), id('enemy-wounddmg'))}
              ${_numField(t('battlesim213.ui.round_limit'), id('enemy-roundlimit'))}
              <p id="${id('encounter-note')}" class="bsim-note" hidden></p>
            </div>
            <div id="${id('status')}" class="bsim-status"></div>
            <div id="${id('luck-prompt')}" class="inv-edit-row bsim-heal-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim213.btn.luck_prompt')}</span>
              <button id="${id('luck-yes')}" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim213.btn.luck_yes')}</button>
              <button id="${id('luck-no')}" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim213.btn.luck_no')}</button>
            </div>
            <div id="${id('surrender-prompt')}" class="inv-edit-row bsim-heal-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim213.ui.enemy_surrenders')}</span>
              <button id="${id('capture')}" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim213.btn.capture')}</button>
              <button id="${id('finish')}" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim213.btn.finish', { n: HERO_POINT_PENALTY })}</button>
              <button id="${id('continue')}" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim213.btn.continue')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${id('round')}" class="inv-add-btn bsim-action-primary">${t('battlesim213.btn.round')}</button>
              <button id="${id('reset')}" class="inv-add-btn">${t('battlesim213.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history">
              <summary id="${id('history-summary')}">${t('battlesim213.history.summary', { n: 0 })}</summary>
              <div id="${id('history-list')}" class="bsim-history-list"></div>
            </details>
            <div id="${id('log')}" class="bsim-log"></div>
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
    element('close').addEventListener('click', close);
    let _mdOnOverlay = false;
    overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) close(); });
    registerPanelShortcut('KeyS', {
      getButton:  () => btn,
      getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(otherId => otherId !== overlay.id),
      open:  open,
      close: close,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) close();
    });

    element('round').addEventListener('click', _runRound);
    element('reset').addEventListener('click', _resetBattle);
    element('luck-yes').addEventListener('click', _testLuck);
    element('luck-no').addEventListener('click', _skipLuck);
    element('capture').addEventListener('click', _captureEnemy);
    element('finish').addEventListener('click', _finishEnemy);
    element('continue').addEventListener('click', _continueAttacking);
    element('psi-use').addEventListener('click', _usePsiPower);
    element('eblast-use').addEventListener('click', _attemptEnergyBlast);

    element('roll').addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.skillInitial   = d.player.superPower === 'strength' ? 13 : (_roll1d6() + 6);
      d.player.staminaInitial = _roll2d6() + 12;
      d.player.luckInitial    = _roll1d6() + 6;
      d.player.skill   = d.player.skillInitial;
      d.player.stamina = d.player.staminaInitial;
      d.player.luck    = d.player.luckInitial;
      d.rolled = true;
      _appendLog(d, t('battlesim213.log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial }));
      saveState();
      _renderAll();
    });

    element('power').addEventListener('change', e => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.superPower = e.target.value;
      saveState();
      _renderInputs();
    });

    element('enemy-pick').addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemy.name = e.target.value;
      if (d.encounter) {
        delete d.encounter;
        const note = element('encounter-note');
        note.textContent = '';
        note.hidden = true;
      }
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
      [id('player-atkmod')]:     ['player', 'attackModifier'],
      [id('player-hero')]:       ['player', 'heroPoints'],
      [id('enemy-skill')]:       ['enemy', 'skill'],
      [id('enemy-stamina')]:     ['enemy', 'stamina'],
      [id('enemy-staminamax')]:  ['enemy', 'staminaMax'],
      [id('enemy-wounddmg')]:    ['player', 'enemyWoundDamage'],
      [id('enemy-roundlimit')]:  ['player', 'forceLossAfterRounds'],
    };
    // Attack modifiers and Hero Points may be negative; other fields stay non-negative.
    const NEGATIVE_OK = new Set([id('player-atkmod'), id('player-hero')]);
    function _applyField(fieldId, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[fieldId];
      if (!map) return;
      val = NEGATIVE_OK.has(fieldId) ? Number(val) : Math.max(0, val);
      if (fieldId === id('player-skill')) val = Math.min(val, d.player.skillInitial);
      if (fieldId === id('player-stamina')) val = Math.min(val, d.player.staminaInitial);
      if (fieldId === id('player-luck')) val = Math.min(val, d.player.luckInitial);
      if (fieldId === id('enemy-stamina')) val = Math.min(val, d.enemy.staminaMax);
      d[map[0]][map[1]] = val;
      if (fieldId === id('player-skillmax')) d.player.skill = Math.min(d.player.skill, val);
      if (fieldId === id('player-staminamax')) d.player.stamina = Math.min(d.player.stamina, val);
      if (fieldId === id('player-luckmax')) d.player.luck = Math.min(d.player.luck, val);
      if (fieldId === id('enemy-staminamax')) d.enemy.stamina = Math.min(d.enemy.stamina, val);
      saveState();
      _renderInputs();
    }
    overlay.querySelectorAll('.inv-qty-input').forEach(input => {
      if (!FIELD_MAP[input.id]) return;
      const allowNegative = NEGATIVE_OK.has(input.id);
      input.addEventListener('input', () => {
        const raw = String(input.value).replace(allowNegative ? /[^0-9-]/g : /[^0-9]/g, '');
        if (raw !== input.value) input.value = raw;
        _applyField(input.id, Number(raw) || 0);
      });
    });
    overlay.querySelectorAll('.inv-qty-btn').forEach(btnEl => {
      btnEl.addEventListener('click', () => {
        const input = document.getElementById(btnEl.dataset.id);
        if (!input || !FIELD_MAP[btnEl.dataset.id]) return;
        const allowNegative = NEGATIVE_OK.has(btnEl.dataset.id);
        const next = (allowNegative ? Math.max(-99, Number(input.value) || 0) : Math.max(0, Number(input.value) || 0)) + Number(btnEl.dataset.delta);
        _applyField(btnEl.dataset.id, next);
      });
    });

    _setupEnemyAutocomplete(id('enemy-pick'), id('enemy-pick-dropdown'), enemy => {
      const d = _data();
      if (!d) return;
      d.enemy.name = enemy.name;
      if (enemy.attack != null) d.enemy.skill = enemy.attack;
      if (enemy.hp != null)     { d.enemy.stamina = enemy.hp; d.enemy.staminaMax = enemy.hp; }
      _resetEncounterProgress(d);
      _resetEncounterKnobs(d);
      const preset = enemy.stats?.fear;
      if (preset) {
        d.encounter = preset;
        if (Number.isSafeInteger(preset.attackModifier)) d.player.attackModifier = preset.attackModifier;
      } else {
        delete d.encounter;
      }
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

  return { init, render, setVisible, loadData: () => loadRoster(apiFetch) };
}
