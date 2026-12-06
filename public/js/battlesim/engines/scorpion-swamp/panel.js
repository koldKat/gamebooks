import { SCORE_LABELS, HEALING_POWDER_HEAL, SIDE_WOUND_DMG } from './rules.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { createEffects } from './effects.js';

import { currentPlaythrough, saveState, apiFetch } from "../../run-context.js";
import { showAlert } from "../../../ui-helpers/confirm.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";

export function createScorpionSwampPanel({ id, stateKey, i18nPrefix }) {
const fieldId = suffix => `${stateKey}-${suffix}`;
const bookText = (key, values) => t(`${i18nPrefix}.${key}`, values);

const simulatorContext = () => ({
  HEALING_POWDER_HEAL, SCORE_LABELS, SIDE_WOUND_DMG, SVG_SKULL, SVG_TROPHY,
  _appendLog, _data, _effectiveSkill, _enemyFloor, _enemyName, _enemyNameSafe, _notReady,
  _recordOutcome, _renderAll, _roll2d6, _sideEnemy2NameSafe, _sideEnemyNameSafe,
  bookText, currentPlaythrough, escapeHtml, saveState, showAlert, stateKey, t,
});
const { _data, _notReady, _appendLog, _recordOutcome } = createState(simulatorContext);
const { _roll2d6, _enemyName, _enemyNameSafe, _sideEnemyNameSafe, _sideEnemy2NameSafe, _effectiveSkill, _resetEncounterKnobs, _enemyFloor, _runRound, _testLuck, _skipLuck, _resetBattle } = createCombat(simulatorContext);
const { _useHealingPowder, _useMistressPotion } = createEffects(simulatorContext);

// Scorpion Swamp combat panel.
// Fighting Fantasy: opposed 2d6 + SKILL; ties miss, normal wounds cost 2 STAMINA.
// Luck modifies a landed hit; narrative bonuses and unmodeled effects are entered manually.
// Provisions have no source quantity/healing rule and are not modeled.


const SVG_SKULL  = `<svg class="sim-icon sim-icon-dead"  viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a8 8 0 0 0-8 8c0 2.8 1.4 5.3 3.6 6.8V20a1 1 0 0 0 1 1h6.8a1 1 0 0 0 1-1v-2.2C18.6 16.3 20 13.8 20 11a8 8 0 0 0-8-8zm-2.5 13v-1.5a.5.5 0 0 0-.5-.5H8l-.5-1 1-1-1-1 1-1H9a2.5 2.5 0 0 1 5 0h.5l1 1-1 1 1 1-.5 1h-1a.5.5 0 0 0-.5.5V16h-4z"/></svg>`;
const SVG_TROPHY = `<svg class="sim-icon sim-icon-win"   viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v7a6 6 0 0 1-12 0V2zm-2 1H2v4a4 4 0 0 0 4 4v-1a3 3 0 0 1-3-3V3zm16 0h2v4a4 4 0 0 1-4 4v-1a3 3 0 0 0 3-3V3zm-7 13v2H9v2h6v-2h-2v-2a6 6 0 0 0 5-5.92V2H6v8.08A6 6 0 0 0 13 16z"/></svg>`;

// Keep lifetime outcomes: admin totals require the full history.

// ── Combat ───────────────────────────────────────────────────────────────────

// Test Your Luck after a hit lands: costs 1 LUCK regardless of outcome. Same
// Lucky/Unlucky table as every other FF sim in this app.

// ── Consumables ─────────────────────────────────────────────────────────────

// ── Render ────────────────────────────────────────────────────────────────

function _renderStatus() {
  const d  = _data();
  const el = document.getElementById(fieldId('status'));
  if (!d || !el) return;
  const notReady = _notReady(d);
  const hasEnemy = d.enemy.staminaMax > 0;
  const floor = _enemyFloor(d);
  if (notReady)                                    el.innerHTML = bookText('status.not_ready');
  else if (d.player.stamina <= 0)                   el.innerHTML = bookText('status.fallen', { skull: SVG_SKULL });
  else if (hasEnemy && d.enemy.stamina <= floor)     el.innerHTML = bookText('status.victory', { trophy: SVG_TROPHY });
  else                                               el.innerHTML = '';
  const over = notReady || d.player.stamina <= 0 || (hasEnemy && d.enemy.stamina <= floor);
  document.getElementById(fieldId('round')).disabled = over || !!d.pendingLuckQueue.length;
  document.getElementById(fieldId('luck-yes')).disabled = notReady || !d.pendingLuckQueue.length || d.player.luck <= 0;
  document.getElementById(fieldId('luck-no')).disabled  = notReady || !d.pendingLuckQueue.length;
}

function _renderItemsHtml(d) {
  return `
    <div class="bsim-tech-row">
      <div class="bsim-tech-name">${bookText('ui.item_helmet_name')} <span class="bsim-tech-uses">${bookText('ui.section', { n: '219' })}</span></div>
      <div class="bsim-tech-desc">${bookText('ui.item_helmet_desc')}</div>
      <div class="bsim-tech-footer"><label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-item-helmet" class="inv-edit-check" ${d.player.hasRangerHelmet ? 'checked' : ''}> ${bookText('ui.have_it')}</label></div>
    </div>
    <div class="bsim-tech-row">
      <div class="bsim-tech-name">${bookText('ui.item_giftsword_name')} <span class="bsim-tech-uses">${bookText('ui.section', { n: '241' })}</span></div>
      <div class="bsim-tech-desc">${bookText('ui.item_giftsword_desc')}</div>
      <div class="bsim-tech-footer"><label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-item-giftsword" class="inv-edit-check" ${d.player.hasGiftSword ? 'checked' : ''}> ${bookText('ui.wielding_it')}</label></div>
    </div>
    <div class="bsim-tech-row">
      <div class="bsim-tech-name">${bookText('ui.item_jaggedsword_name')} <span class="bsim-tech-uses">${bookText('ui.section', { n: '140/340' })}</span></div>
      <div class="bsim-tech-desc">${bookText('ui.item_jaggedsword_desc')}</div>
      <div class="bsim-tech-footer"><label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-item-jaggedsword" class="inv-edit-check" ${d.player.hasJaggedSword ? 'checked' : ''}> ${bookText('ui.wielding_it')}</label></div>
    </div>
    <div class="bsim-tech-row">
      <div class="bsim-tech-name">${bookText('ui.item_powder_name')} <span class="bsim-tech-uses">${bookText('ui.section', { n: '246/67' })}</span></div>
      <div class="bsim-tech-desc">${bookText('ui.item_powder_desc', { n: HEALING_POWDER_HEAL })}</div>
      <div class="bsim-tech-footer">
        <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-item-powder" class="inv-edit-check" ${d.player.hasHealingPowder ? 'checked' : ''}> ${bookText('ui.have_it')}</label>
        <button id="${stateKey}-use-powder" class="inv-edit-done bsim-ae-roll-btn" type="button" ${(!d.player.hasHealingPowder || d.player.healingPowderUsed) ? 'disabled' : ''}>${d.player.healingPowderUsed ? bookText('btn.used') : bookText('btn.use')}</button>
      </div>
    </div>
    <div class="bsim-tech-row">
      <div class="bsim-tech-name">${bookText('ui.item_mistress_name')} <span class="bsim-tech-uses">${bookText('ui.section', { n: '164' })}</span></div>
      <div class="bsim-tech-desc">${bookText('ui.item_mistress_desc')}</div>
      <div class="bsim-tech-footer">
        <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-item-mistress" class="inv-edit-check" ${d.player.hasMistressPotion ? 'checked' : ''}> ${bookText('ui.have_it')}</label>
        <select id="${stateKey}-mistress-score" class="inv-edit-input bsim-select" ${(!d.player.hasMistressPotion || d.player.mistressPotionUsed) ? 'disabled' : ''}>
          <option value="skill" ${d.player.mistressPotionScore === 'skill' ? 'selected' : ''}>${bookText('ui.skill')}</option>
          <option value="stamina" ${d.player.mistressPotionScore === 'stamina' ? 'selected' : ''}>${bookText('ui.stamina')}</option>
          <option value="luck" ${d.player.mistressPotionScore === 'luck' ? 'selected' : ''}>${bookText('ui.luck')}</option>
        </select>
        <button id="${stateKey}-use-mistress" class="inv-edit-done bsim-ae-roll-btn" type="button" ${(!d.player.hasMistressPotion || d.player.mistressPotionUsed) ? 'disabled' : ''}>${d.player.mistressPotionUsed ? bookText('btn.used') : bookText('btn.drink')}</button>
      </div>
    </div>`;
}

function _renderHistory() {
  const d      = _data();
  const sumEl  = document.getElementById(fieldId('history-summary'));
  const listEl = document.getElementById(fieldId('history-list'));
  if (!d || !sumEl || !listEl) return;
  sumEl.textContent = bookText('history.summary', { n: d.history.length });
  if (!d.history.length) {
    listEl.innerHTML = `<div class="bsim-history-empty">${bookText('history.empty')}</div>`;
    return;
  }
  listEl.innerHTML = d.history.slice().reverse().map(h => {
    const icon   = h.outcome === 'win' ? SVG_TROPHY : SVG_SKULL;
    const result = h.outcome === 'win' ? bookText('history.won') : bookText('history.lost');
    const date   = new Date(h.ts).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    return `<div class="bsim-history-row">
      <span>${icon} ${escapeHtml(h.enemy)} - ${result}</span>
      <span class="bsim-history-meta">STAMINA ${h.playerStamina}/${h.playerStaminaMax} · ${date}</span>
    </div>`;
  }).join('');
}

function _renderLog() {
  const d  = _data();
  const el = document.getElementById(fieldId('log'));
  if (!el || !d) return;
  el.innerHTML = d.log.slice().reverse().join('<br>');
}

function _renderInputs() {
  const d = _data();
  if (!d) return;

  document.getElementById(fieldId('player-skill')).value      = d.player.skill;
  document.getElementById(fieldId('player-skillmax')).value   = d.player.skillInitial;
  document.getElementById(fieldId('player-stamina')).value    = Math.min(d.player.stamina, d.player.staminaInitial);
  document.getElementById(fieldId('player-staminamax')).value = d.player.staminaInitial;
  document.getElementById(fieldId('player-luck')).value       = d.player.luck;
  document.getElementById(fieldId('player-luckmax')).value    = d.player.luckInitial;
  document.getElementById(fieldId('player-atkmod')).value     = d.player.attackModifier;

  const rollBtn = document.getElementById(fieldId('roll'));
  rollBtn.disabled = d.rolled;
  rollBtn.textContent = d.rolled ? bookText('btn.rolled') : bookText('btn.roll');

  document.getElementById(fieldId('enemy-pick')).value    = d.enemy.name;
  document.getElementById(fieldId('enemy-skill')).value   = d.enemy.skill;
  document.getElementById(fieldId('enemy-stamina')).value    = Math.min(d.enemy.stamina, d.enemy.staminaMax);
  document.getElementById(fieldId('enemy-staminamax')).value = d.enemy.staminaMax;
  document.getElementById(fieldId('enemy-wounddmg')).value   = d.player.enemyWoundDamage;
  document.getElementById(fieldId('enemy-winhits')).value    = d.player.winAfterHits;
  document.getElementById(fieldId('enemy-floor')).value      = d.player.enemyStaminaFloor;

  document.getElementById(fieldId('paired')).checked = d.pairedFight;
  document.getElementById(fieldId('side-pick')).value = d.sideEnemy.name;
  document.getElementById(fieldId('side-skill')).value = d.sideEnemy.skill;
  document.getElementById(fieldId('side-staminamax')).value = d.sideEnemy.staminaMax;
  document.getElementById(fieldId('side-fields')).style.display = d.pairedFight ? '' : 'none';

  document.getElementById(fieldId('triple')).checked = d.tripleFight;
  document.getElementById(fieldId('triple-row')).style.display = d.pairedFight ? '' : 'none';
  document.getElementById(fieldId('side2-pick')).value = d.sideEnemy2.name;
  document.getElementById(fieldId('side2-skill')).value = d.sideEnemy2.skill;
  document.getElementById(fieldId('side2-staminamax')).value = d.sideEnemy2.staminaMax;
  document.getElementById(fieldId('side2-fields')).style.display = (d.pairedFight && d.tripleFight) ? '' : 'none';

  document.getElementById(fieldId('item-list')).innerHTML = _renderItemsHtml(d);

  const pendingEl = document.getElementById(fieldId('luck-prompt'));
  pendingEl.style.display = d.pendingLuckQueue.length ? '' : 'none';

  _renderStatus();
}

function _renderAll() {
  _renderInputs();
  _renderLog();
  _renderHistory();
}

function render() {
  const overlay = document.getElementById(fieldId('overlay'));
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
  document.getElementById(fieldId('overlay')).classList.add('active');
}

function close() {
  document.getElementById(fieldId('overlay'))?.classList.remove('active');
}

function setVisible(visible) {
  const btn = document.getElementById(fieldId('btn'));
  if (btn) btn.style.display = visible ? '' : 'none';
  if (!visible) close();
}

// ── Enemy autocomplete (fed by book_enemies, seeded per book_id) ───────────

let _enemyList = null;
async function _loadEnemyList() {
  if (_enemyList) return _enemyList;
  try {
    const res = await apiFetch(`/api/books/${id}/enemies`);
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
      `<li role="option" id="${dropdownId}-opt-${i}" data-idx="${i}">${escapeHtml(e.name)}<span class="ac-sub">${bookText('ui.skill')}: ${e.attack ?? '?'} · ${bookText('ui.stamina')}: ${e.hp ?? '?'}</span></li>`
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
  overlay.id        = fieldId('overlay');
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
            <div class="bsim-side-title">${bookText('ui.you')}</div>
            <div class="inv-edit-row bsim-life-roll-row">
              <button id="${stateKey}-roll" class="inv-edit-done bsim-ae-roll-btn" type="button">${bookText('btn.roll')}</button>
            </div>
            ${_numField(bookText('ui.skill'), fieldId('player-skill'))}
            ${_numField(bookText('ui.skill_initial'), fieldId('player-skillmax'))}
            ${_numField(bookText('ui.stamina'), fieldId('player-stamina'))}
            ${_numField(bookText('ui.stamina_initial'), fieldId('player-staminamax'))}
            ${_numField(bookText('ui.luck'), fieldId('player-luck'))}
            ${_numField(bookText('ui.luck_initial'), fieldId('player-luckmax'))}
            ${_numField(bookText('ui.atkmod'), fieldId('player-atkmod'))}
          </div>
          <div class="bsim-side">
            <div class="bsim-side-title">${bookText('ui.enemy')}</div>
            <div class="inv-edit-row">
              <span class="inv-edit-label bsim-stat-label">${bookText('ui.pick')}</span>
              <div class="autocomplete-wrap bsim-enemy-ac">
                <input id="${stateKey}-enemy-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-enemy-pick-dropdown">
                <ul id="${stateKey}-enemy-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
              </div>
            </div>
            ${_numField(bookText('ui.skill'), fieldId('enemy-skill'))}
            ${_numField(bookText('ui.stamina'), fieldId('enemy-stamina'))}
            ${_numField(bookText('ui.stamina_max'), fieldId('enemy-staminamax'))}
            ${_numField(bookText('ui.wound_dmg'), fieldId('enemy-wounddmg'))}
            ${_numField(bookText('ui.win_after_hits'), fieldId('enemy-winhits'))}
            ${_numField(bookText('ui.stamina_floor'), fieldId('enemy-floor'))}
            <div class="inv-edit-row">
              <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-paired" class="inv-edit-check"> ${bookText('ui.paired_toggle')}</label>
            </div>
            <div id="${stateKey}-side-fields" style="display:none">
              <div class="inv-edit-row">
                <span class="inv-edit-label bsim-stat-label">${bookText('ui.pick')}</span>
                <div class="autocomplete-wrap bsim-enemy-ac">
                  <input id="${stateKey}-side-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-side-pick-dropdown">
                  <ul id="${stateKey}-side-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                </div>
              </div>
              ${_numField(bookText('ui.skill'), fieldId('side-skill'))}
              ${_numField(bookText('ui.stamina_max'), fieldId('side-staminamax'))}
              <div id="${stateKey}-triple-row" class="inv-edit-row" style="display:none">
                <label class="inv-edit-check-label"><input type="checkbox" id="${stateKey}-triple" class="inv-edit-check"> ${bookText('ui.triple_toggle')}</label>
              </div>
              <div id="${stateKey}-side2-fields" style="display:none">
                <div class="inv-edit-row">
                  <span class="inv-edit-label bsim-stat-label">${bookText('ui.pick')}</span>
                  <div class="autocomplete-wrap bsim-enemy-ac">
                    <input id="${stateKey}-side2-pick" class="inv-edit-input" type="text" autocomplete="off" readonly role="combobox" aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" aria-controls="${stateKey}-side2-pick-dropdown">
                    <ul id="${stateKey}-side2-pick-dropdown" class="autocomplete-dropdown" role="listbox"></ul>
                  </div>
                </div>
                ${_numField(bookText('ui.skill'), fieldId('side2-skill'))}
                ${_numField(bookText('ui.stamina_max'), fieldId('side2-staminamax'))}
              </div>
            </div>
          </div>
          <div id="${stateKey}-status" class="bsim-status"></div>
          <div id="${stateKey}-luck-prompt" class="inv-edit-row bsim-heal-row" style="display:none">
            <span class="inv-edit-label bsim-stat-label">${bookText('btn.luck_prompt')}</span>
            <button id="${stateKey}-luck-yes" class="inv-edit-done bsim-heal-btn" type="button">${bookText('btn.luck_yes')}</button>
            <button id="${stateKey}-luck-no" class="inv-edit-done bsim-heal-btn" type="button">${bookText('btn.luck_no')}</button>
          </div>
          <div class="inv-modal-ftr">
            <button id="${stateKey}-round" class="inv-add-btn bsim-action-primary">${bookText('btn.round')}</button>
            <button id="${stateKey}-reset" class="inv-add-btn">${bookText('btn.reset')}</button>
          </div>
        </div>
        <div class="bsim-col bsim-col-right">
          <details class="bsim-history" open>
            <summary>${bookText('ui.items')}</summary>
            <div id="${stateKey}-item-list" class="bsim-tech-list"></div>
          </details>
          <details class="bsim-history">
            <summary id="${stateKey}-history-summary">${bookText('history.summary', { n: 0 })}</summary>
            <div id="${stateKey}-history-list" class="bsim-history-list"></div>
          </details>
          <div id="${stateKey}-log" class="bsim-log"></div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const btn = document.createElement('button');
  btn.id            = fieldId('btn');
  btn.innerHTML     = shortcutLabel(t('battlesim.title'));
  btn.style.display = 'none';
  getPlayBtnRow().appendChild(btn);

  btn.addEventListener('click', open);
  document.getElementById(fieldId('close')).addEventListener('click', close);
  let _mdOnOverlay = false;
  overlay.addEventListener('mousedown', e => { _mdOnOverlay = e.target === overlay; });
  overlay.addEventListener('click', e => { if (e.target === overlay && _mdOnOverlay) close(); });
  registerPanelShortcut('KeyS', {
    getButton:  () => btn,
    getOverlay: () => overlay,
    otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== fieldId('overlay')),
    open:  open,
    close: close,
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && overlay.classList.contains('active')) close();
  });

  document.getElementById(fieldId('round')).addEventListener('click', _runRound);
  document.getElementById(fieldId('reset')).addEventListener('click', _resetBattle);
  document.getElementById(fieldId('luck-yes')).addEventListener('click', _testLuck);
  document.getElementById(fieldId('luck-no')).addEventListener('click', _skipLuck);

  document.getElementById(fieldId('roll')).addEventListener('click', () => {
    const d = _data();
    if (!d || d.rolled) return;
    d.player.skillInitial   = 1 + Math.floor(Math.random() * 6) + 6;
    d.player.staminaInitial = _roll2d6() + 12;
    d.player.luckInitial    = 1 + Math.floor(Math.random() * 6) + 6;
    d.player.skill   = d.player.skillInitial;
    d.player.stamina = d.player.staminaInitial;
    d.player.luck    = d.player.luckInitial;
    d.rolled = true;
    _appendLog(d, bookText('log.rolled', { skill: d.player.skillInitial, stamina: d.player.staminaInitial, luck: d.player.luckInitial }));
    saveState();
    _renderAll();
  });

  document.getElementById(fieldId('enemy-pick')).addEventListener('input', e => {
    const d = _data();
    if (!d) return;
    d.enemy.name = e.target.value;
    saveState();
  });

  document.getElementById(fieldId('side-pick')).addEventListener('input', e => {
    const d = _data();
    if (!d) return;
    d.sideEnemy.name = e.target.value;
    saveState();
  });

  document.getElementById(fieldId('side2-pick')).addEventListener('input', e => {
    const d = _data();
    if (!d) return;
    d.sideEnemy2.name = e.target.value;
    saveState();
  });

  document.getElementById(fieldId('paired')).addEventListener('change', e => {
    const d = _data();
    if (!d) return;
    d.pairedFight = e.target.checked;
    if (!d.pairedFight) d.tripleFight = false;
    saveState();
    _renderInputs();
  });

  document.getElementById(fieldId('triple')).addEventListener('change', e => {
    const d = _data();
    if (!d) return;
    d.tripleFight = e.target.checked;
    saveState();
    _renderInputs();
  });

  document.getElementById(fieldId('item-list')).addEventListener('click', e => {
    if (e.target.id === fieldId('use-powder')) _useHealingPowder();
    else if (e.target.id === fieldId('use-mistress')) _useMistressPotion();
  });

  const ITEM_CHECKBOX_MAP = {
    [fieldId('item-helmet')]:      'hasRangerHelmet',
    [fieldId('item-giftsword')]:   'hasGiftSword',
    [fieldId('item-jaggedsword')]: 'hasJaggedSword',
    [fieldId('item-powder')]:      'hasHealingPowder',
    [fieldId('item-mistress')]:    'hasMistressPotion',
  };
  document.getElementById(fieldId('item-list')).addEventListener('change', e => {
    const d = _data();
    if (!d) return;
    if (e.target.id === fieldId('mistress-score')) {
      d.player.mistressPotionScore = e.target.value;
      saveState();
      return;
    }
    const key = ITEM_CHECKBOX_MAP[e.target.id];
    if (!key) return;
    d.player[key] = e.target.checked;
    saveState();
    _renderInputs();
  });

  // Plain numeric steppers
  const FIELD_MAP = {
    [fieldId('player-skill')]:      ['player', 'skill'],
    [fieldId('player-skillmax')]:   ['player', 'skillInitial'],
    [fieldId('player-stamina')]:    ['player', 'stamina'],
    [fieldId('player-staminamax')]: ['player', 'staminaInitial'],
    [fieldId('player-luck')]:       ['player', 'luck'],
    [fieldId('player-luckmax')]:    ['player', 'luckInitial'],
    [fieldId('player-atkmod')]:     ['player', 'attackModifier'],
    [fieldId('enemy-skill')]:       ['enemy', 'skill'],
    [fieldId('enemy-stamina')]:        ['enemy', 'stamina'],
    [fieldId('enemy-staminamax')]:     ['enemy', 'staminaMax'],
    [fieldId('enemy-wounddmg')]:       ['player', 'enemyWoundDamage'],
    [fieldId('enemy-winhits')]:        ['player', 'winAfterHits'],
    [fieldId('enemy-floor')]:          ['player', 'enemyStaminaFloor'],
    [fieldId('side-skill')]:        ['sideEnemy', 'skill'],
    [fieldId('side-staminamax')]:   ['sideEnemy', 'staminaMax'],
    [fieldId('side2-skill')]:       ['sideEnemy2', 'skill'],
    [fieldId('side2-staminamax')]:  ['sideEnemy2', 'staminaMax'],
  };
  function _applyField(id, val) {
    const d = _data();
    if (!d) return;
    const map = FIELD_MAP[id];
    if (!map) return;
    // Allow negative attack modifiers; other fields stay non-negative.
    val = id === fieldId('player-atkmod') ? Number(val) : Math.max(0, val);
    if (id === fieldId('player-skill')) val = Math.min(val, d.player.skillInitial);
    if (id === fieldId('player-stamina')) val = Math.min(val, d.player.staminaInitial);
    if (id === fieldId('player-luck')) val = Math.min(val, d.player.luckInitial);
    if (id === fieldId('enemy-stamina')) val = Math.min(val, d.enemy.staminaMax);
    if (id === fieldId('enemy-floor')) val = Math.min(val, d.enemy.staminaMax || 9999);
    d[map[0]][map[1]] = val;
    if (id === fieldId('player-skillmax')) d.player.skill = Math.min(d.player.skill, val);
    if (id === fieldId('player-staminamax')) d.player.stamina = Math.min(d.player.stamina, val);
    if (id === fieldId('player-luckmax')) d.player.luck = Math.min(d.player.luck, val);
    if (id === fieldId('enemy-staminamax')) d.enemy.stamina = Math.min(d.enemy.stamina, val);
    saveState();
    _renderInputs();
  }
  overlay.querySelectorAll(`.inv-qty-input[id^="${stateKey}-"]`).forEach(input => {
    if (!FIELD_MAP[input.id]) return;
    const allowNegative = input.id === fieldId('player-atkmod');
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
      const allowNegative = btnEl.dataset.id === fieldId('player-atkmod');
      const next = (allowNegative ? Math.max(-99, Number(input.value) || 0) : Math.max(0, Number(input.value) || 0)) + Number(btnEl.dataset.delta);
      _applyField(btnEl.dataset.id, next);
    });
  });

  _setupEnemyAutocomplete(fieldId('enemy-pick'), fieldId('enemy-pick-dropdown'), enemy => {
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
  _setupEnemyAutocomplete(fieldId('side-pick'), fieldId('side-pick-dropdown'), enemy => {
    const d = _data();
    if (!d) return;
    d.sideEnemy.name = enemy.name;
    if (enemy.attack != null) d.sideEnemy.skill = enemy.attack;
    if (enemy.hp != null)     d.sideEnemy.staminaMax = enemy.hp;
    saveState();
    _renderAll();
  });
  _setupEnemyAutocomplete(fieldId('side2-pick'), fieldId('side2-pick-dropdown'), enemy => {
    const d = _data();
    if (!d) return;
    d.sideEnemy2.name = enemy.name;
    if (enemy.attack != null) d.sideEnemy2.skill = enemy.attack;
    if (enemy.hp != null)     d.sideEnemy2.staminaMax = enemy.hp;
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

return { init, render, setVisible };
}
