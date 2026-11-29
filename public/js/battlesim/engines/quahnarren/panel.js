// Connect the Quahnarren rules to the shared simulator layout and saved run.
import {createD20Forms} from '../d20/forms.js';
import {createOpponentEditor} from '../../opponents.js';
import {advanceFight, canAskForAssistance, startFight, statKeys} from './combat.js';
import {renderReport} from './report.js';

const empty = {setup: null, fight: null, history: []};
const busy = state => state.fight?.status === 'fighting';
const options = {helmet: 'helmetDamage', playerWounds: 'wounds', enemyWounds: 'wounds', avoided: 'avoidableDamage', aligned: 'assistance'};

export function createQuahnarrenPanel({document, definition, t, getRoster, getRun, getBookId,
  isReadOnly, saveState, getButtonRow, showAlert, showConfirm, registerShortcut}) {
  const id = definition.stateKey;
  const ui = createD20Forms(document, id, (key, values) => t(definition.i18nPrefix + '.' + key, values));
  const fields = {}, situational = {};
  let overlay, launcher, actions, report, encounter, alternate, notes, editor, start, healthRoll;
  let renderedRun, renderedState, renderedSetup;
  const close = () => overlay?.classList.remove('active');
  const preset = () => getRoster().find(entry => String(entry.section) === encounter.value);

  function snapshot() {
    const run = getRun();
    if (!run || Number(getBookId()) !== definition.id) return null;
    const stored = run[id];
    return {run, stored, state: stored ?? empty};
  }

  function update(expected, apply) {
    const current = snapshot();
    if (!expected || isReadOnly() || current?.run !== expected.run || current.stored !== expected.stored) return;
    try {
      current.run[id] = apply(current.state);
      saveState();
      render();
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      showAlert(ui.tr('invalid'));
    }
  }

  function selectEncounter(saved) {
    const entry = preset();
    alternate.value = entry ? String(Boolean(entry.alternate)) : String(Boolean(saved?.alternate));
    alternate.closest('label').hidden = Boolean(entry);
    notes.textContent = entry?.notes?.join(' ') ?? '';
    notes.hidden = !notes.textContent;
    for (const [key, input] of Object.entries(situational)) {
      input.closest('label').hidden = !entry?.rules?.[options[key]];
      if (input.type === 'checkbox') input.checked = saved?.[key] ?? false;
      else input.value = saved?.[key] ?? (key === 'helmet' ? 'none' : 0);
    }
    editor.fixCount(Boolean(entry));
    editor.set(entry?.opponents ?? saved?.opponents ?? [{}]);
  }

  function readSetup() {
    const entry = preset();
    const player = Object.fromEntries(statKeys.map(key => [key, ui.number(fields[key])]));
    const opponents = entry?.opponents ?? editor.read().map(row => ({...row, name: row.displayName || ui.tr('opponent')}));
    const selectedOptions = Object.fromEntries(Object.entries(situational).map(([key, input]) => [key,
      input.type === 'checkbox' ? input.checked : input.type === 'number' ? ui.number(input) : input.value]));
    return {...selectedOptions, player, opponents, alternate: alternate.value === 'true',
      name: entry?.name ?? ui.tr('freeBattle'), section: entry?.section ?? null, rules: entry?.rules};
  }

  function saveOutcome(state, fight) {
    if (fight.status === 'fighting') return {...state, fight};
    const ts = Math.max(Date.now(), (state.history.at(-1)?.ts ?? 0) + 1);
    const entry = {ts, enemy: fight.name, section: fight.section, outcome: fight.status, rounds: fight.rounds};
    const health = fight.player.health || state.setup.player.health;
    return {...state, fight, setup: {...state.setup, player: {...state.setup.player, health}},
      history: [...state.history.slice(-199), entry]};
  }

  function renderActions(current) {
    actions.replaceChildren();
    if (!busy(current.state)) return;
    const fight = current.state.fight;
    const act = action => update(current, state => saveOutcome(state, advanceFight(state.fight, action)));
    if (fight.decision) {
      const box = fight.opponents[fight.active];
      const heavy = ui.button(actions, 'heavy', () => act('heavy'));
      heavy.textContent = ui.tr('heavyWithDice', {dice: box.streak});
      ui.button(actions, fight.rule.stopOnStrikeSet ? 'endObjective' : 'charge', () => act('continue'));
    } else ui.button(actions, 'roll', () => act('roll'));
    if (canAskForAssistance(fight)) ui.button(actions, 'ask', () => act('ask'));
    ui.button(actions, 'cancel', () => showConfirm(ui.tr('cancelConfirm'), () => {
      update(current, state => ({...state, fight: null}));
    }));
  }

  function render() {
    if (!overlay) return;
    const current = snapshot();
    if (!current) { renderedRun = renderedState = renderedSetup = undefined; close(); return; }
    if (current.run === renderedRun && current.stored === renderedState) return;
    const {state} = current;
    const locked = busy(state) || isReadOnly();
    const saved = state.setup;
    const player = busy(state) ? state.fight.player : (saved?.player ?? definition.defaults);
    for (const key of statKeys) fields[key].value = player[key];
    if (current.run !== renderedRun || saved !== renderedSetup) {
      encounter.value = saved?.section ?? '';
      selectEncounter(saved);
    }
    renderedRun = current.run;
    renderedState = current.stored;
    renderedSetup = saved;
    for (const input of [...Object.values(fields), ...Object.values(situational), encounter, alternate, start, healthRoll]) input.disabled = locked;
    editor.lock(locked || Boolean(preset()));
    renderActions(current);
    if (locked && isReadOnly()) for (const button of actions.querySelectorAll('button')) button.disabled = true;
    renderReport(report, ui, state);
  }

  function init() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = id + '-overlay';
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal bsim-compact-form" role="dialog" aria-modal="true" aria-labelledby="${id}-title">
        <div class="inv-modal-hdr"><span id="${id}-title" class="inv-modal-title"></span><button type="button" class="inv-close-btn">&times;</button></div>
        <div class="bsim-body"><div class="bsim-col bsim-col-left"></div><div class="bsim-col bsim-col-right"><div class="bsim-report"></div></div></div>
      </div>`;
    overlay.querySelector('.inv-modal-title').textContent = definition.title;
    const closer = overlay.querySelector('.inv-close-btn');
    closer.setAttribute('aria-label', t('btn.close'));
    closer.addEventListener('click', close);
    report = overlay.querySelector('.bsim-report');
    const left = overlay.querySelector('.bsim-col-left');
    ui.text(left, ui.tr('rules'));
    encounter = ui.field(left, 'encounter', {entries: [['', ui.tr('freeBattle')], ...getRoster().map(entry => [entry.section, ui.tr('encounterLabel', entry)])]});
    encounter.addEventListener('change', () => { selectEncounter(); editor.lock(Boolean(preset())); });
    notes = ui.text(left, '');
    alternate = ui.field(left, 'mode', {entries: [['false', ui.tr('sequential')], ['true', ui.tr('alternating')]]});
    const playerGroup = ui.group(left, 'player', true);
    for (const key of statKeys) fields[key] = ui.field(playerGroup, key, {type: 'number', min: key === 'health' ? 1 : 0, max: 10000});
    healthRoll = ui.button(playerGroup, 'rollHealth', () => {
      fields.health.value = 37 + Math.floor(Math.random() * 6) + Math.floor(Math.random() * 6);
    });
    situational.helmet = ui.field(left, 'helmet', {entries: ['none', 'leather', 'metal'].map(key => [key, ui.tr(key)])});
    for (const key of ['playerWounds', 'enemyWounds']) situational[key] = ui.field(left, key, {type: 'number', value: 0, max: 10000});
    for (const key of ['avoided', 'aligned']) situational[key] = ui.checkbox(left, key);
    const enemyDefaults = {expertise: 7, armour: 4, perception: 7, health: 12};
    editor = createOpponentEditor({document, id, t, presets: getRoster().flatMap(entry => entry.opponents),
      fields: statKeys.map(key => ({key, label: ui.tr(key), min: key === 'health' ? 1 : 0, max: 10000, defaultValue: enemyDefaults[key]}))});
    left.append(editor.element);
    start = ui.button(left, 'start', () => update(snapshot(), state => {
      if (busy(state)) return state;
      const setup = readSetup();
      return saveOutcome({...state, setup}, startFight(setup));
    }));
    actions = ui.text(left, '', 'div');
    document.body.append(overlay);
    launcher = document.createElement('button');
    launcher.id = id + '-btn';
    launcher.style.display = 'none';
    getButtonRow().append(launcher);
    launcher.addEventListener('click', () => {
      if (!snapshot()) return;
      render();
      overlay.classList.add('active');
    });
    registerShortcut({button: launcher, overlay, open: () => launcher.click(), close});
    let backdrop = false;
    overlay.addEventListener('mousedown', event => { backdrop = event.target === overlay; });
    overlay.addEventListener('click', event => { if (backdrop && event.target === overlay) close(); });
  }

  return {init, render, setVisible(visible) {
    if (launcher) launcher.style.display = visible ? '' : 'none';
    if (!visible) close();
  }};
}
