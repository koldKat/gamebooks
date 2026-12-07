import { createState } from './state.js';
import { createCombat } from './combat.js';
import { selectTarget, startEncounter } from './encounter.js';
import { currentPlaythrough, saveState, apiFetch, currentBookId } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t as translate } from "../../../i18n.js";

export function createRebelPlanetPanel(definition, { REBEL_RULES, encounters, loadRoster }) {
  const panelId = name => `sim${definition.id}-${name}`;
  const element = name => document.getElementById(panelId(name));
  const activeRun = () => currentBookId === definition.id ? currentPlaythrough() : null;
  const t = (key, values) => translate(key.replace(/^battlesim214(?=\.)/, definition.i18nPrefix), values);

  const simulatorContext = () => ({
    definition, REBEL_RULES, SVG_SKULL, SVG_TROPHY, _appendLog, _data, _enemyNameSafe,
    _enemyName, _notReady, _recordOutcome, _renderAll, _resolveRoundEnd, _roll1d6, _roll2d6,
    currentPlaythrough: activeRun, escapeHtml, saveState, showAlert, t,
  });
  const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext);
  const { _roll2d6, _roll1d6, _enemyName, _enemyNameSafe, _resetEncounterKnobs, _runRound, _resolveRoundEnd, _testLuck, _skipLuck, _resetBattle } = createCombat(simulatorContext);

  const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
  const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

  // ── Render ────────────────────────────────────────────────────────────────

  function _renderStatus() {
    const d  = _data();
    const el = element('status');
    if (!d || !el) return;
    const notReady = _notReady(d);
    const encounter = d.encounter;
    const result = encounter?.result;
    const hasEnemy = d.enemy.staminaMax > 0;
    if (notReady)                              el.innerHTML = t('battlesim214.status.not_ready');
    else if (result === 'stopped')             el.textContent = t('battlesim214.log.encounter_stopped');
    else if (result === 'loss' || (!encounter && d.player.stamina <= 0))
      el.innerHTML = t('battlesim214.status.fallen', { skull: SVG_SKULL });
    else if (result === 'win' || (!encounter && hasEnemy && d.enemy.stamina <= 0))
      el.innerHTML = t('battlesim214.status.victory', { trophy: SVG_TROPHY });
    else                                        el.innerHTML = '';
    const over = notReady || d.player.stamina <= 0 || (encounter ? !!result : hasEnemy && d.enemy.stamina <= 0);
    const roundDisabled = over || !!d.pendingLuckQueue.length;
    element('round').disabled = roundDisabled;
    element('round').textContent = t(encounter?.pendingAntenna != null
      ? 'battlesim214.btn.normal_blow' : 'battlesim214.btn.round');
    element('antenna').disabled = roundDisabled;
    element('luck-yes').disabled = notReady || !d.pendingLuckQueue.length || d.player.luck <= 0;
    element('luck-no').disabled  = notReady || !d.pendingLuckQueue.length;
  }

  function _renderHistory() {
    const d      = _data();
    const sumEl  = element('history-summary');
    const listEl = element('history-list');
    if (!d || !sumEl || !listEl) return;
    sumEl.textContent = t('battlesim214.history.summary', { n: d.history.length });
    if (!d.history.length) {
      listEl.innerHTML = `<div class="bsim-history-empty">${t('battlesim214.history.empty')}</div>`;
      return;
    }
    listEl.innerHTML = d.history.slice().reverse().map(h => {
      const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
      const result = h.outcome === 'win' ? t('battlesim214.history.won') : t('battlesim214.history.lost');
      const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `<div class="bsim-history-row">
        <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
        <span class="bsim-history-meta">${t('battlesim214.ui.stamina')} ${h.playerStamina}/${h.playerStaminaMax} · ${date}</span>
      </div>`;
    }).join('');
  }

  function _renderLog() {
    const d  = _data();
    const el = element('log');
    if (!el || !d) return;
    el.innerHTML = d.log.slice().reverse().join('<br>');
  }

  function renderEncounter(d) {
    const encounter = d.encounter;
    const started = Boolean(encounter && d.roundsThisBattle > 0 && !encounter.result);
    element('preset').value = encounter?.section ?? '';
    element('preset').disabled = started;
    for (const field of element('custom').querySelectorAll('input,button')) field.disabled = Boolean(encounter);
    element('custom').hidden = Boolean(encounter);
    element('encounter-controls').hidden = !encounter;
    element('antenna').hidden = encounter?.pendingAntenna == null;
    for (const field of element('player-stats').querySelectorAll('input,button')) {
      field.disabled = started || field === element('roll') && d.rolled;
    }
    if (!encounter) return;
    const { rules, opponents } = encounter;
    const opponentLabel = opponent =>
      `${opponent.name} · ${t('battlesim214.ui.skill')} ${rules.threshold ? '—' : opponent.skill} · ${t('battlesim214.ui.stamina')} ${Math.max(0, opponent.stamina)}/${opponent.staminaMax}`;
    const target = element('target');
    const simultaneous = rules.order === 'simultaneous';
    element('target-row').hidden = !simultaneous;
    element('opponents').innerHTML = simultaneous ? '' : opponents.map(opponent =>
      `<div>${escapeHtml(opponentLabel(opponent))}</div>`).join('');
    if (simultaneous) {
      target.replaceChildren(...opponents.map((opponent, index) => {
        const option = new Option(opponentLabel(opponent), index);
        option.disabled = opponent.stamina <= 0;
        return option;
      }));
      target.value = encounter.target;
      target.disabled = Boolean(encounter.result || d.pendingLuckQueue.length);
    }
    element('unarmed-row').hidden = !rules.chooseUnarmed;
    element('unarmed').checked = encounter.unarmed;
    element('unarmed').disabled = started;
    element('advantage-row').hidden = !(rules.antenna || rules.opponentPenalty);
    element('advantage-label').textContent = t(rules.antenna
      ? 'battlesim214.ui.antenna_known' : 'battlesim214.ui.opponent_penalty');
    element('advantage').checked = encounter.advantage;
    element('advantage').disabled = started;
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

    const rollBtn = element('roll');
    rollBtn.disabled = d.rolled;
    rollBtn.textContent = d.rolled ? t('battlesim214.btn.rolled') : t('battlesim214.btn.roll');

    element('enemy-pick').value       = d.enemy.name;
    element('enemy-skill').value      = d.enemy.skill;
    element('enemy-stamina').value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
    element('enemy-staminamax').value = d.enemy.staminaMax;
    element('enemy-wounddmg').value   = d.player.enemyWoundDamage;
    element('enemy-roundlimit').value = d.player.forceLossAfterRounds;
    element('enemy-tail').checked     = d.player.hasTailAttack;
    element('enemy-escalating').checked = d.player.escalatingDamage;

    const pendingLuckEl = element('luck-prompt');
    pendingLuckEl.style.display = d.pendingLuckQueue.length ? '' : 'none';

    renderEncounter(d);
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
      _enemyList = res.ok ? (await res.json()).filter(row => row.attack != null || row.hp != null) : [];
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
        `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${t('battlesim214.ui.skill')}:${e.attack ?? '?'} ${t('battlesim214.ui.stamina')}:${e.hp ?? '?'}</span></li>`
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
    overlay.id        = panelId('overlay');
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal">
        <div class="inv-modal-hdr">
          <span class="inv-modal-title">${t('battlesim.title')}</span>
          <button id="${panelId('close')}" class="inv-close-btn" aria-label="${t('btn.close')}">✕</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left">
            <div class="bsim-side" id="${panelId('player-stats')}">
              <div class="bsim-side-title">${t('battlesim214.ui.you')}</div>
              <div class="inv-edit-row bsim-life-roll-row">
                <button id="${panelId('roll')}" class="inv-edit-done bsim-ae-roll-btn" type="button">${t('battlesim214.btn.roll')}</button>
              </div>
              ${_numField(t('battlesim214.ui.skill'), panelId('player-skill'))}
              ${_numField(t('battlesim214.ui.skill_initial'), panelId('player-skillmax'))}
              ${_numField(t('battlesim214.ui.stamina'), panelId('player-stamina'))}
              ${_numField(t('battlesim214.ui.stamina_initial'), panelId('player-staminamax'))}
              ${_numField(t('battlesim214.ui.luck'), panelId('player-luck'))}
              ${_numField(t('battlesim214.ui.luck_initial'), panelId('player-luckmax'))}
              ${_numField(t('battlesim214.ui.atkmod'), panelId('player-atkmod'))}
            </div>
            <div class="bsim-side">
              <div class="bsim-side-title">${t('battlesim214.ui.enemy')}</div>
              <label class="inv-edit-row" ${encounters.length ? '' : 'hidden'}>
                <span class="inv-edit-label bsim-stat-label">${t('battlesim214.ui.encounter')}</span>
                <select class="inv-edit-input" id="${panelId('preset')}">
                  <option value="">${t('battlesim214.ui.custom')}</option>
                  ${encounters.map(preset => `<option value="${preset.section}">${escapeHtml(`${preset.section} · ${preset.name}`)}</option>`).join('')}
                </select>
              </label>
              <div id="${panelId('encounter-controls')}" hidden>
                <div id="${panelId('opponents')}"></div>
                <label class="inv-edit-row" id="${panelId('target-row')}">
                  <span class="inv-edit-label bsim-stat-label">${t('battlesim214.ui.target')}</span>
                  <select class="inv-edit-input" id="${panelId('target')}"></select>
                </label>
                <div id="${panelId('unarmed-row')}">${_checkField(t('battlesim214.ui.unarmed'), panelId('unarmed'))}</div>
                <div id="${panelId('advantage-row')}">
                  <label class="inv-edit-row">
                    <span class="inv-edit-label bsim-stat-label" id="${panelId('advantage-label')}"></span>
                    <input type="checkbox" class="inv-edit-check" id="${panelId('advantage')}">
                  </label>
                </div>
              </div>
              <div id="${panelId('custom')}">
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${t('battlesim214.ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${panelId('enemy-pick')}" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${panelId('enemy-pick-dropdown')}">
                  <ul id="${panelId('enemy-pick-dropdown')}" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(t('battlesim214.ui.skill'), panelId('enemy-skill'))}
              ${_numField(t('battlesim214.ui.stamina'), panelId('enemy-stamina'))}
              ${_numField(t('battlesim214.ui.stamina_max'), panelId('enemy-staminamax'))}
              ${_numField(t('battlesim214.ui.wound_dmg'), panelId('enemy-wounddmg'))}
              ${_numField(t('battlesim214.ui.round_limit'), panelId('enemy-roundlimit'))}
              ${_checkField(t('battlesim214.ui.tail_toggle'), panelId('enemy-tail'))}
              ${_checkField(t('battlesim214.ui.escalating_toggle'), panelId('enemy-escalating'))}
              </div>
            </div>
            <div id="${panelId('status')}" class="bsim-status"></div>
            <div id="${panelId('luck-prompt')}" class="inv-edit-row bsim-heal-row" style="display:none">
              <span class="inv-edit-label bsim-stat-label">${t('battlesim214.btn.luck_prompt')}</span>
              <button id="${panelId('luck-yes')}" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim214.btn.luck_yes')}</button>
              <button id="${panelId('luck-no')}" class="inv-edit-done bsim-heal-btn" type="button">${t('battlesim214.btn.luck_no')}</button>
            </div>
            <div class="inv-modal-ftr">
              <button id="${panelId('round')}" class="inv-add-btn bsim-action-primary">${t('battlesim214.btn.round')}</button>
              <button id="${panelId('antenna')}" class="inv-add-btn" hidden>${t('battlesim214.btn.antenna')}</button>
              <button id="${panelId('reset')}" class="inv-add-btn">${t('battlesim214.btn.reset')}</button>
            </div>
          </div>
          <div class="bsim-col bsim-col-right">
            <details class="bsim-history">
              <summary id="${panelId('history-summary')}">${t('battlesim214.history.summary', { n: 0 })}</summary>
              <div id="${panelId('history-list')}" class="bsim-history-list"></div>
            </details>
            <div id="${panelId('log')}" class="bsim-log"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const btn = document.createElement('button');
    btn.id            = panelId('btn');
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
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== panelId('overlay')),
      open:  open,
      close: close,
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) close();
    });

    element('round').addEventListener('click', () => _runRound());
    element('antenna').addEventListener('click', () => _runRound(true));
    element('reset').addEventListener('click', _resetBattle);
    element('luck-yes').addEventListener('click', _testLuck);
    element('luck-no').addEventListener('click', _skipLuck);
    element('preset').addEventListener('change', event => {
      const d = _data();
      if (!d || event.currentTarget.disabled) return;
      const preset = encounters.find(item => item.section === Number(event.currentTarget.value));
      if (preset) startEncounter(d, preset);
      else {
        delete d.encounter;
        d.pendingLuckQueue = [];
        d.roundsThisBattle = 0;
      }
      saveState();
      _renderAll();
    });
    element('target').addEventListener('change', event => {
      const d = _data();
      if (!d?.encounter || event.currentTarget.disabled) return;
      selectTarget(d.encounter, Number(event.currentTarget.value));
      saveState();
    });
    for (const key of ['unarmed', 'advantage']) {
      element(key).addEventListener('change', event => {
        const d = _data();
        if (!d?.encounter || event.currentTarget.disabled) return;
        d.encounter[key] = event.currentTarget.checked;
        saveState();
        _renderAll();
      });
    }

    element('roll').addEventListener('click', () => {
      const d = _data();
      if (!d || d.rolled) return;
      d.player.skillInitial   = _roll1d6() + 6;
      d.player.staminaInitial = _roll2d6() + 12;
      d.player.luckInitial    = _roll1d6() + 6;
      d.player.skill   = d.player.skillInitial;
      d.player.stamina = d.player.staminaInitial;
      d.player.luck    = d.player.luckInitial;
      d.rolled = true;
      _appendLog(d, t('battlesim214.log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial }));
      saveState();
      _renderAll();
    });

    element('enemy-pick').addEventListener('input', e => {
      const d = _data();
      if (!d) return;
      d.enemy.name = e.target.value;
      saveState();
    });

    element('enemy-tail').addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.player.hasTailAttack = e.target.checked;
      saveState();
    });
    element('enemy-escalating').addEventListener('change', e => {
      const d = _data();
      if (!d) return;
      d.player.escalatingDamage = e.target.checked;
      d.enemyHitStreak = 0;
      saveState();
    });

    // Plain numeric steppers
    const FIELD_MAP = {
      [panelId('player-skill')]:      ['player', 'skill'],
      [panelId('player-skillmax')]:   ['player', 'skillInitial'],
      [panelId('player-stamina')]:    ['player', 'stamina'],
      [panelId('player-staminamax')]: ['player', 'staminaInitial'],
      [panelId('player-luck')]:       ['player', 'luck'],
      [panelId('player-luckmax')]:    ['player', 'luckInitial'],
      [panelId('player-atkmod')]:     ['player', 'attackModifier'],
      [panelId('enemy-skill')]:       ['enemy', 'skill'],
      [panelId('enemy-stamina')]:     ['enemy', 'stamina'],
      [panelId('enemy-staminamax')]:  ['enemy', 'staminaMax'],
      [panelId('enemy-wounddmg')]:    ['player', 'enemyWoundDamage'],
      [panelId('enemy-roundlimit')]:  ['player', 'forceLossAfterRounds'],
    };
    // Attack modifier is the only field allowed to go negative (a fight-long
    // Attack Strength penalty) - every other field stays clamped to 0 or above.
    const NEGATIVE_OK = new Set([panelId('player-atkmod')]);
    function _applyField(id, val) {
      const d = _data();
      if (!d) return;
      const map = FIELD_MAP[id];
      if (!map) return;
      val = NEGATIVE_OK.has(id) ? Number(val) : Math.max(0, val);
      if (id === panelId('player-skill')) val = Math.min(val, d.player.skillInitial);
      if (id === panelId('player-stamina')) val = Math.min(val, d.player.staminaInitial);
      if (id === panelId('player-luck')) val = Math.min(val, d.player.luckInitial);
      if (id === panelId('enemy-stamina')) val = Math.min(val, d.enemy.staminaMax);
      d[map[0]][map[1]] = val;
      if (id === panelId('player-skillmax')) d.player.skill = Math.min(d.player.skill, val);
      if (id === panelId('player-staminamax')) d.player.stamina = Math.min(d.player.stamina, val);
      if (id === panelId('player-luckmax')) d.player.luck = Math.min(d.player.luck, val);
      if (id === panelId('enemy-staminamax')) d.enemy.stamina = Math.min(d.enemy.stamina, val);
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

    _setupEnemyAutocomplete(panelId('enemy-pick'), panelId('enemy-pick-dropdown'), enemy => {
      const d = _data();
      if (!d) return;
      d.enemy.name = enemy.name;
      if (enemy.attack != null) d.enemy.skill = enemy.attack;
      if (enemy.hp != null)     { d.enemy.stamina = enemy.hp; d.enemy.staminaMax = enemy.hp; }
      d.roundsThisBattle = 0;
      d.pendingLuckQueue = [];
      _resetEncounterKnobs(d);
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

  function _checkField(label, id) {

    return `
      <div class="inv-edit-row">
        <span class="inv-edit-label bsim-stat-label">${label}</span>
        <input id="${id}" class="inv-edit-check" type="checkbox">
      </div>`;
  }

  return { init, render, setVisible, loadData: () => loadRoster(apiFetch) };
}
