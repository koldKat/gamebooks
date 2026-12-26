import { decorateOutcome, decorateHistory } from '../../outcome.js';
import { definition, roster as defaultRoster } from './definition.js';
import * as combat from './combat.js';
import { createState } from './state.js';
import { createOpponentEditor } from '../../opponents.js';
import { currentBookId, currentPlaythrough, saveState } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from '../../../core/util.js';
import { t } from '../../../i18n.js';

const escape = value => String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const active = fight => Boolean(fight && !fight.outcome);

export function createDawnPanel({document, t, getRun, getBookId, saveState, showAlert, showConfirm, getButtonRow, registerShortcut = () => {}},
  edition = definition, roster = defaultRoster) {
  const ID = edition.stateKey;
  const tk = (key, values) => t(edition.i18nPrefix + '.' + key, values);
  const el = key => document.getElementById(ID + '-' + key);
  const store = createState(() => ({currentBookId: getBookId(), currentPlaythrough: getRun, saveState}), edition);
  const button = key => `<button type="button" class="inv-add-btn bsim-action-btn" id="${ID}-${key}">${escape(tk(key))}</button>`;
  const number = (key, min, max) => `<label class="inv-edit-row"><span>${escape(tk(key))}</span><input class="inv-edit-input" type="number" min="${min}" max="${max}" step="1" id="${ID}-${key}" required></label>`;
  const check = key => `<label class="bsim-checkbox"><input type="checkbox" id="${ID}-${key}">${escape(tk(key))}</label>`;
  let shownRun, editor, editorRun, rendered, characterRun, characterStamp;
  function close() { el('overlay')?.classList.remove('active'); rendered = null; }
  function change(update) {
    if (getRun() !== shownRun || Number(getBookId()) !== edition.id || !el('overlay')?.classList.contains('active')) { close(); return; }
    try { if (store.change(update)) render(true); } catch { showAlert(tk('invalid')); }
  }
  function confirmed(key, update) {
    const run = getRun(), before = store.read();
    showConfirm(tk(key), () => { if (getRun() === run && store.read() === before) change(update); });
  }
  function numeric(key) {
    if (!el(key).value.trim()) throw new RangeError('Missing value');
    return Number(el(key).value);
  }
  function readCharacter() {
    const character = {...store.read().character};
    for (const key of ['skill', 'stamina', 'maxStamina', 'potions', 'modifier']) character[key] = numeric(key);
    for (const key of ['unarmed', 'vigour', 'restoration']) character[key] = el(key).checked;
    return combat.validateCharacter(character);
  }
  function saveOpponent() {
    if (!active(store.read()?.fight)) change(data => { data.opponents = editor.snapshot(); });
  }
  function updateFight(data, fight) {
    data.fight = fight;
    for (const event of fight.events) data.log.push(tk('event.' + event.kind, {...event,
      enemyLoss: event.enemyLoss === 'K' ? tk('killed') : event.enemyLoss,
      playerLoss: event.playerLoss === 'K' ? tk('killed') : event.playerLoss,
      destination: event.destination ?? '—'}));
  }
  function render(force = false) {
    if (!el('overlay')?.classList.contains('active')) return;
    if (getRun() !== shownRun || Number(getBookId()) !== edition.id) { close(); return; }
    const data = store.read();
    if (!data || !force && rendered === data) return;
    rendered = data;
    const fight = data.fight, locked = active(fight), character = data.character;
    if (editorRun !== getRun()) { editorRun = getRun(); editor.set(data.opponents ?? [roster.encounters[0]]); }
    editor.lock(locked); editor.fixCount(true);
    const stamp = JSON.stringify(character);
    if (characterRun !== getRun() || characterStamp !== stamp || locked) {
      characterRun = getRun(); characterStamp = stamp;
      for (const key of ['skill', 'stamina', 'maxStamina', 'potions', 'modifier']) el(key).value = character[key];
      for (const key of ['unarmed', 'vigour', 'restoration']) el(key).checked = character[key];
    }
    for (const key of ['skill', 'stamina', 'maxStamina', 'potions', 'modifier', 'unarmed', 'vigour', 'restoration', 'encounter', 'newCharacter', 'saveCharacter']) el(key).disabled = locked;
    el('start').disabled = locked;
    el('round').disabled = !locked;
    el('escape').disabled = !locked || fight.encounter.escapeAfter === null || fight.rounds < fight.encounter.escapeAfter;
    el('cancel').disabled = !locked;
    el('water').disabled = locked;
    const canHeal = !locked && character.stamina > 0 && character.stamina < character.maxStamina;
    el('potion').disabled = !canHeal || !character.potions || !fight || !['win', 'escape'].includes(fight.outcome);
    el('restore').disabled = !canHeal || !character.restoration || !el('water').checked;
    el('pick').disabled = !locked || !el('manual').checked;
    el('status').textContent = tk('status.' + (fight?.outcome ?? (fight ? 'active' : 'ready')));
    el('destination').textContent = fight?.destination ? tk('destination', {section: fight.destination}) : '';
    el('totals').textContent = fight ? tk('totals', {player: character.stamina, enemy: fight.enemy.stamina,
      ratio: fight.ratio, rounds: fight.rounds}) : '';
    el('log').innerHTML = data.log.slice(-80).map(line => '<div>' + escape(line) + '</div>').join('');
    el('history').innerHTML = data.history.slice(-40).reverse().map(row => '<div>' + escape(row.enemy + ': ' + tk('status.' + row.outcome)) + '</div>').join('');
    decorateOutcome(el('status'), fight?.outcome);
    decorateHistory(el('history'), data.history.slice(-40).reverse());
  }
  function open() {
    if (Number(getBookId()) !== edition.id || !getRun()) { showAlert(t('battlesim.no_active_playthrough')); return; }
    shownRun = getRun(); editorRun = null; characterRun = null;
    try {
      if (!store.read()) store.change(data => { data.character = combat.newCharacter(); });
      el('overlay').classList.add('active'); render(true); el('close').focus();
    } catch { close(); showAlert(tk('invalid')); }
  }
  function heal(kind) {
    change(data => {
      if (active(data.fight) || kind === 'potion' && !['win', 'escape'].includes(data.fight?.outcome)) throw new RangeError('Healing unavailable');
      const character = combat.restore(readCharacter(), kind, el('water').checked);
      data.character = character;
      if (data.fight) data.fight.character = structuredClone(character);
      data.log.push(tk('healed', {stamina: character.stamina}));
    });
  }
  function init() {
    if (el('overlay')) return;
    const overlay = document.createElement('div'); overlay.id = ID + '-overlay'; overlay.className = 'inv-overlay';
    const encounterSelect = `<label class="inv-edit-row"><span>${escape(tk('encounter'))}</span><select class="inv-edit-input" id="${ID}-encounter">${roster.encounters.map(row => `<option value="${row.section}">${escape(tk('encounter.' + row.section))}</option>`).join('')}</select></label>`;
    overlay.innerHTML = `<div class="inv-modal bsim-modal bsim-compact-form" role="dialog" aria-modal="true" aria-labelledby="${ID}-title"><div class="inv-modal-hdr"><span class="inv-modal-title" id="${ID}-title">${escape(tk('title'))}</span><button type="button" class="inv-close-btn" id="${ID}-close" aria-label="${escape(t('btn.close'))}">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"><p>${escape(tk('note'))}</p><div class="bsim-side"><div class="bsim-side-title">${escape(tk('character'))}</div>${number('skill', 0, 1000)}${number('stamina', 0, 10000)}${number('maxStamina', 1, 10000)}${number('modifier', -1000, 1000)}${number('potions', 0, 1)}${check('unarmed')}${check('vigour')}${check('restoration')}<div class="bsim-btn-row">${button('newCharacter')}${button('saveCharacter')}</div></div>${encounterSelect}<div id="${ID}-editor"></div><p>${escape(tk('combatNote'))}</p><div class="bsim-btn-row">${button('start')}${button('round')}${button('escape')}${button('cancel')}</div>${check('manual')}${number('pick', 0, 9)}${check('water')}<div class="bsim-btn-row">${button('potion')}${button('restore')}</div></div><div class="bsim-col bsim-col-right"><div class="bsim-status" role="status" aria-live="polite" id="${ID}-status"></div><p id="${ID}-destination"></p><p id="${ID}-totals"></p><div class="bsim-log" id="${ID}-log"></div><details class="bsim-history"><summary>${escape(tk('history'))}</summary><div class="bsim-history-list" id="${ID}-history"></div></details></div></div></div>`;
    document.body.appendChild(overlay);
    editor = createOpponentEditor({document, id: ID, t, language: edition.language ?? 'bg', fields: [
      {key: 'skill', label: tk('skill'), min: 0, max: 1000},
      {key: 'stamina', label: tk('stamina'), min: 1, max: 10000},
    ], presets: roster.encounters, onSelect(opponent) {
      el('encounter').value = opponent.section;
      saveOpponent();
    }});
    el('editor').appendChild(editor.element);
    editor.element.addEventListener('input', saveOpponent); editor.element.addEventListener('change', saveOpponent);
    const trigger = document.createElement('button'); trigger.id = ID + '-btn'; trigger.style.display = 'none'; trigger.textContent = t('battlesim.title');
    getButtonRow().appendChild(trigger); trigger.addEventListener('click', open);
    el('pick').value = 0;
    for (const key of ['manual', 'water']) el(key).addEventListener('change', () => render(true));
    el('encounter').addEventListener('change', () => {
      if (active(store.read()?.fight)) return;
      editor.set([roster.encounters.find(row => row.section === Number(el('encounter').value))]);
      saveOpponent(); render(true);
    });
    el('close').addEventListener('click', close);
    let backdrop = false;
    overlay.addEventListener('mousedown', event => { backdrop = event.target === overlay; });
    overlay.addEventListener('click', event => { if (backdrop && event.target === overlay) close(); });
    overlay.addEventListener('keydown', event => { if (event.key === 'Escape' && !event.defaultPrevented) { event.stopPropagation(); close(); } });
    el('newCharacter').addEventListener('click', () => confirmed('newCharacterConfirm', data => {
      if (active(data.fight)) throw new RangeError('Fight active');
      data.character = combat.newCharacter(); data.fight = null; data.log = [];
    }));
    el('saveCharacter').addEventListener('click', () => change(data => {
      if (active(data.fight)) throw new RangeError('Fight active');
      data.character = readCharacter(); data.fight = null;
    }));
    el('start').addEventListener('click', () => change(data => {
      if (active(data.fight)) throw new RangeError('Fight active');
      data.character = readCharacter(); data.opponents = editor.snapshot();
      updateFight(data, combat.startFight(data.character, editor.read()[0], numeric('encounter'), roster.encounters));
    }));
    el('round').addEventListener('click', () => change(data => updateFight(data,
      combat.round(data.fight, el('manual').checked ? numeric('pick') : combat.randomNumber()))));
    el('escape').addEventListener('click', () => change(data => updateFight(data, combat.escapeFight(data.fight))));
    el('cancel').addEventListener('click', () => confirmed('cancelConfirm', data => updateFight(data, combat.cancelFight(data.fight))));
    el('potion').addEventListener('click', () => heal('potion'));
    el('restore').addEventListener('click', () => heal('restoration'));
    registerShortcut({button: trigger, overlay, open, close});
  }
  return {init, render, open, close, setVisible(visible) {
    if (el('btn')) el('btn').style.display = visible ? '' : 'none';
    if (!visible) { close(); shownRun = null; }
  }};
}

export function bindDawnPanel(edition, roster) {
  return createDawnPanel({document, t, getRun: currentPlaythrough, getBookId: () => currentBookId, saveState,
  showAlert, showConfirm, getButtonRow: getPlayBtnRow, registerShortcut({button, overlay, open, close}) {
    button.innerHTML = shortcutLabel(t('battlesim.title'));
    registerPanelShortcut('KeyS', {getButton: () => button, getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close});
  }}, edition, roster);
}

const panel = bindDawnPanel(definition, defaultRoster);
export function initSim809() { panel.init(); }
export function renderSim809() { panel.render(); }
export function setSim809Visible(visible) { panel.setVisible(visible); }
export { initSim809 as init, renderSim809 as render, setSim809Visible as setVisible };
