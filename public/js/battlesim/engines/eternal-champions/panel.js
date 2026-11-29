import {createD20Forms} from '../d20/forms.js';
import {createOpponentEditor} from '../../opponents.js';
import {activeTargets, advanceEternalFight, startEternalFight} from './combat.js';
import {opponentName, renderEternalReport} from './report.js';

const defaults = {
  hp: 9, maxHp: 9, power: 3, defence: 3, recovery: 3, innerStrength: 5,
  move: 'powerStrike', eagleClaw: false, medkitUses: 0,
};
const emptyState = {setup: null, fight: null, history: []};
const isFighting = state => state.fight?.status === 'fighting';

export function createEternalPanel({
  document, definition, t, getRoster, getRun, getBookId, isReadOnly, saveState,
  getButtonRow, showAlert, showConfirm, registerShortcut,
}) {
  const id = definition.stateKey;
  const ui = createD20Forms(document, id, (key, params) => t(definition.i18nPrefix + '.' + key, params));
  const fields = {};
  let overlay, launcher, setup, editor, encounter, mode, initiative, note, start, actions, report;
  let renderedRun, renderedState;

  function snapshot() {
    const run = getRun();
    if (!run || Number(getBookId()) !== definition.id) return null;
    const original = run[id];
    return {run, original, state: original ?? emptyState};
  }

  function update(expected, change) {
    const current = snapshot();
    if (!expected || isReadOnly() || current?.run !== expected.run || current.original !== expected.original) return;
    try {
      current.run[id] = change(current.state);
      saveState();
      render();
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      showAlert(ui.tr('invalid'));
    }
  }

  function selectedEncounter() {
    return getRoster().find(row => String(row.section) === encounter.value);
  }

  function applyEncounter(saved) {
    const preset = selectedEncounter();
    const example = {displayName: '', hp: 8, power: 3, defence: 3, retreatAt: 0};
    mode.closest('label').hidden = initiative.closest('label').hidden = Boolean(preset);
    mode.value = preset?.mode ?? saved?.mode ?? 'sequential';
    initiative.value = preset?.initiative ?? saved?.initiative ?? 'player';
    editor.fixCount(Boolean(preset));
    editor.set(preset?.opponents ?? saved?.opponents ?? [example]);
    const absorption = preset?.opponents[0]?.damageAbsorption;
    note.textContent = [preset?.note,
      absorption && ui.tr('shieldRule', {absorption}),
      preset?.assist && ui.tr('assistRule', preset.assist),
    ].filter(Boolean).join(' ');
    note.hidden = !note.textContent;
  }

  function readSetup() {
    const player = {...defaults};
    for (const [key, input] of Object.entries(fields)) {
      player[key] = input.type === 'checkbox' ? input.checked
        : input.type === 'number' ? ui.number(input) : input.value;
    }
    const preset = selectedEncounter();
    const opponents = preset?.opponents ?? editor.read().map(row => ({...row, name: row.displayName}));
    return {
      player, opponents, initiative: initiative.value, mode: mode.value,
      section: preset?.section ?? null, name: preset?.name ?? ui.tr('freeBattle'),
      winSections: preset?.winSections ?? [],
      ...(preset?.assist && {assist: preset.assist}),
    };
  }

  function act(expected, action) {
    update(expected, state => {
      const fight = advanceEternalFight(state.fight, action);
      if (fight.status === 'fighting') return {...state, fight};
      const entry = {
        ts: Math.max(Date.now(), (state.history.at(-1)?.ts ?? 0) + 1),
        enemy: fight.name, section: fight.section, outcome: fight.status, rounds: fight.round,
      };
      return {
        ...state, fight, setup: {...state.setup, player: fight.player},
        history: [...state.history.slice(-199), entry],
      };
    });
  }

  function renderActions(current) {
    actions.replaceChildren();
    if (!isFighting(current.state)) return;
    const {fight} = current.state;
    const {player} = fight;
    if (fight.turn === 'player') {
      const entries = activeTargets(fight).map(index => [index, opponentName(fight, index)]);
      const target = entries.length > 1 ? ui.field(actions, 'target', {entries}) : null;
      const move = player.move !== 'revitalize' && player.innerStrength
        ? ui.checkbox(actions, player.move) : null;
      const eagleClaw = player.eagleClaw && player.innerStrength ? ui.checkbox(actions, 'eagleClaw') : null;
      const attack = ui.button(actions, 'attack', () => act(current, {
        kind: 'attack', target: Number(target?.value ?? entries[0][0]),
        move: move?.checked, eagleClaw: eagleClaw?.checked,
      }));
      const syncAttack = () => {
        attack.disabled = Number(move?.checked ?? false) + Number(eagleClaw?.checked ?? false) > player.innerStrength;
      };
      move?.addEventListener('change', syncAttack);
      eagleClaw?.addEventListener('change', syncAttack);
    } else {
      ui.button(actions, 'enemyAttack', () => act(current, {kind: 'enemy'}));
    }
    if (player.hp < player.maxHp) {
      if (player.move === 'revitalize' && player.innerStrength && player.recovery) {
        ui.button(actions, 'revitalize', () => act(current, {kind: 'revitalize'}));
      }
      if (player.medkitUses) ui.button(actions, 'medkit', () => act(current, {kind: 'medkit'}));
    }
    ui.button(actions, 'cancel', () => showConfirm(ui.tr('cancelConfirm'), () => {
      update(current, state => ({...state, fight: null}));
    }));
  }

  function render() {
    if (!overlay) return;
    const current = snapshot();
    if (!current) {
      close();
      return;
    }
    if (current.run === renderedRun && current.original === renderedState) return;
    renderedRun = current.run;
    renderedState = current.original;
    const {state} = current;
    const locked = isFighting(state);
    const saved = state.setup;
    const player = locked ? state.fight.player : (saved?.player ?? defaults);
    for (const [key, input] of Object.entries(fields)) {
      if (input.type === 'checkbox') input.checked = player[key];
      else input.value = player[key];
      input.disabled = locked;
    }
    encounter.value = saved?.section ?? '';
    applyEncounter(saved);
    encounter.disabled = mode.disabled = initiative.disabled = start.disabled = locked;
    editor.lock(locked || Boolean(selectedEncounter()));
    renderActions(current);
    renderEternalReport(report, ui, state);
  }

  function close() {
    overlay?.classList.remove('active');
  }

  function init() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = id + '-overlay';
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `
      <div class="inv-modal bsim-modal bsim-compact-form" role="dialog" aria-modal="true" aria-labelledby="${id}-title">
        <div class="inv-modal-hdr">
          <span id="${id}-title" class="inv-modal-title"></span>
          <button type="button" class="inv-close-btn">&times;</button>
        </div>
        <div class="bsim-body">
          <div class="bsim-col bsim-col-left"></div>
          <div class="bsim-col bsim-col-right"><div class="bsim-report"></div></div>
        </div>
      </div>`;
    overlay.querySelector('.inv-modal-title').textContent = definition.title;
    const closer = overlay.querySelector('.inv-close-btn');
    closer.setAttribute('aria-label', t('btn.close'));
    closer.addEventListener('click', close);
    report = overlay.querySelector('.bsim-report');
    const left = overlay.querySelector('.bsim-col-left');
    ui.text(left, ui.tr('rules'));
    setup = ui.text(left, '', 'div');
    const entries = [['', ui.tr('freeBattle')], ...getRoster().map(row => [
      row.section, ui.tr('encounterLabel', row),
    ])];
    encounter = ui.field(setup, 'encounter', {entries});
    encounter.addEventListener('change', () => {
      applyEncounter();
      editor.lock(Boolean(selectedEncounter()));
    });
    note = ui.text(setup, '');
    mode = ui.field(setup, 'mode', {entries: ['sequential', 'simultaneous'].map(key => [key, ui.tr(key)])});
    initiative = ui.field(setup, 'initiative', {entries: ['player', 'enemy'].map(key => [key, ui.tr(key)])});
    const playerGroup = ui.group(setup, 'player', true);
    const limits = {
      hp: [1, Number.MAX_SAFE_INTEGER], maxHp: [1, Number.MAX_SAFE_INTEGER],
      power: [0, 5], defence: [0, 5], recovery: [0, 5],
      innerStrength: [0, Number.MAX_SAFE_INTEGER], medkitUses: [0, 2],
    };
    for (const [key, [min, max]] of Object.entries(limits)) {
      if (key === 'medkitUses' && definition.medkit === false) continue;
      fields[key] = ui.field(playerGroup, key, {type: 'number', min, max, value: defaults[key]});
    }
    fields.move = ui.field(playerGroup, 'move', {
      entries: ['powerStrike', 'monkeyHeart', 'revitalize'].map(key => [key, ui.tr(key)]),
    });
    if (definition.eagleClaw !== false) fields.eagleClaw = ui.checkbox(playerGroup, 'eagleClaw');
    editor = createOpponentEditor({
      document, id, t,
      presets: getRoster().flatMap(row => row.opponents),
      fields: [
        {key: 'hp', label: ui.tr('hp'), min: 1, defaultValue: 8},
        {key: 'power', label: ui.tr('power'), max: 5, defaultValue: 3},
        {key: 'defence', label: ui.tr('defence'), max: 5, defaultValue: 3},
        {key: 'retreatAt', label: ui.tr('retreatAt'), defaultValue: 0},
      ],
    });
    setup.append(editor.element);
    start = ui.button(setup, 'start', () => update(snapshot(), state => {
      const config = readSetup();
      const fight = {
        ...startEternalFight(config.player, config),
        name: config.name, section: config.section, winSections: config.winSections,
      };
      return {...state, setup: config, fight};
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
    let backdropPressed = false;
    overlay.addEventListener('mousedown', event => { backdropPressed = event.target === overlay; });
    overlay.addEventListener('click', event => { if (backdropPressed && event.target === overlay) close(); });
    overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    });
  }

  return {init, render, setVisible(visible) {
    if (launcher) launcher.style.display = visible ? '' : 'none';
    if (!visible) close();
  }};
}
