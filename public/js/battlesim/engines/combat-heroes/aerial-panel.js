import { createD20Forms } from '../d20/forms.js';
import { decorateOutcome, renderHistory } from '../../outcome.js';
import {
  aerialAttitudes, aerialMoves, allowedAerialMove, canAerialFire, currentAerialSkill,
  decideAerialSeparation, firingResult, resolveAerialRound, startAerialDuel,
} from './aerial.js';

const sides = ['player', 'opponent'];
const areas = ['front', 'side', 'rear'];
const ranges = ['close', 'medium', 'long'];

export function createAerialPanel(getContext, { definition, getRoster }) {
  const { id, stateKey, i18nPrefix } = definition;
  const ui = createD20Forms(document, stateKey, key => getContext().t('combatAerial.' + key));
  const labels = keys => keys.map(key => [key, ui.tr(key)]);
  const number = (root, key, value, min, max) => ui.field(root, key, { type: 'number', value, min, max });
  let overlay, launcher, setup, turn, separation, report, history, currentRun;
  let setupFields, turnFields, decisions, callers, separateAt, encounter, encounterHelp;

  const close = () => overlay?.classList.remove('active');
  const matchingRun = () => Number(getContext().bookId) === id ? getContext().run : null;
  const activeFight = () => matchingRun()?.[stateKey]?.fight;

  function change(update) {
    const context = getContext();
    const run = matchingRun();
    if (!run || run !== currentRun || context.readOnly) return;
    const previous = run[stateKey];
    if (previous && previous.rulesVersion !== 1) return;
    try {
      const state = structuredClone(previous ?? { rulesVersion: 1, fight: null, history: [] });
      update(state);
      if (matchingRun() !== run || run[stateKey] !== previous) return;
      const fight = state.fight;
      if (['win', 'loss'].includes(fight?.result) && !fight.recorded
          && fight.log.some(event => ['hit', 'miss', 'critical'].includes(event.type))) {
        fight.recorded = true;
        state.history.push({ enemy: getRoster().opponent.title, outcome: fight.result,
          ts: Math.max(Date.now(), (state.history.at(-1)?.ts ?? 0) + 1) });
      }
      state.history = state.history.slice(-200);
      run[stateKey] = state;
      getContext().saveState();
      render();
    } catch (error) {
      const translated = ui.tr(error.message);
      getContext().showAlert(translated === 'combatAerial.' + error.message ? ui.tr('invalid') : translated);
    }
  }

  function makeSetup(parent, side, rules) {
    const group = ui.group(parent, side, side === 'player');
    const result = {
      skill: number(group, 'skill', rules.startingValues.skill, 0, 999),
      endurance: number(group, 'endurance', rules.startingValues.endurance, 1, 999),
      boxes: Object.fromEntries(areas.map(area => [area, number(group, area, rules.boxes[area], 1, rules.boxes[area])])),
    };
    return result;
  }

  function makeTurn(parent, side) {
    const group = ui.group(parent, side, side === 'player');
    const move = ui.field(group, 'move', { entries: labels(Object.keys(aerialMoves)), value: 'J' });
    const fire = ui.checkbox(group, 'fire');
    const shot = ui.group(group, 'shot', true);
    const range = ui.field(shot, 'range', { entries: labels(ranges), value: 'medium' });
    const attitude = ui.field(shot, 'attitude', { entries: labels(Object.keys(aerialAttitudes)) });
    const critical = ui.group(shot, 'critical', true);
    const criticalArea = ui.field(critical, 'criticalArea', { entries: labels(areas) });
    const criticalCall = number(critical, 'criticalCall', '', 1, 5);
    const criticalAnswer = number(critical, 'criticalAnswer', '', 1, 5);
    return { move, fire, shot, range, attitude, critical, criticalArea, criticalCall, criticalAnswer };
  }

  function syncTurn(fight = activeFight()) {
    if (!fight || fight.result || fight.separated) return;
    const fireAny = sides.some(side => turnFields[side].fire.checked);
    for (const field of Object.values(callers)) field.parentElement.hidden = !fireAny;
    let playerCall, opponentCall;
    if (fireAny) {
      try {
        playerCall = ui.number(callers.player);
        opponentCall = ui.number(callers.opponent);
      } catch {
        // The critical controls appear once both ordinary callouts are in range.
      }
    }
    for (const side of sides) {
      const fields = turnFields[side];
      const ship = fight[side];
      for (const option of fields.move.options) option.disabled = !allowedAerialMove(ship, option.value, fight.round);
      if (fields.move.selectedOptions[0]?.disabled) {
        fields.move.value = [...fields.move.options].find(option => !option.disabled)?.value ?? '';
      }
      fields.shot.hidden = !fields.fire.checked;
      const critical = fields.fire.checked && playerCall && opponentCall
        && canAerialFire(ship, fields.range.value, fight.round)
        && firingResult(getRoster()[side], ship, fields.range.value, playerCall, opponentCall) === '★';
      fields.critical.hidden = !critical;
      const options = aerialAttitudes[fields.attitude.value];
      fields.criticalArea.parentElement.hidden = options.length === 1;
      for (const option of fields.criticalArea.options) option.disabled = !options.includes(option.value);
      if (!options.includes(fields.criticalArea.value)) fields.criticalArea.value = options[0];
    }
  }

  function readTurn() {
    const fireAny = sides.some(side => turnFields[side].fire.checked);
    const plan = { separation: separateAt.value };
    if (fireAny) {
      plan.playerCall = ui.number(callers.player);
      plan.opponentCall = ui.number(callers.opponent);
    }
    for (const side of sides) {
      const field = turnFields[side];
      plan[side] = {
        move: field.move.value, fire: field.fire.checked, onTarget: field.fire.checked,
        range: field.range.value, attitude: field.attitude.value, criticalArea: field.criticalArea.value,
        criticalCall: ui.number(field.criticalCall, true), criticalAnswer: ui.number(field.criticalAnswer, true),
      };
    }
    return plan;
  }

  function resetTurn() {
    for (const side of sides) {
      const field = turnFields[side];
      field.criticalCall.value = field.criticalAnswer.value = callers[side].value = '';
      field.fire.checked = false;
    }
    separateAt.value = '';
  }

  function render() {
    if (!overlay) return;
    const run = matchingRun();
    if (!run) { currentRun = null; close(); return; }
    const roster = getRoster();
    if (run !== currentRun) {
      for (const side of sides) {
        const fields = setupFields[side];
        fields.skill.value = roster[side].startingValues.skill;
        fields.endurance.value = roster[side].startingValues.endurance;
        for (const area of areas) fields.boxes[area].value = roster[side].boxes[area];
      }
      encounter.value = '';
      resetTurn();
    }
    currentRun = run;
    const state = run[stateKey];
    const fight = state?.fight;
    const inProgress = fight && !fight.result;
    const locked = getContext().readOnly;
    setup.hidden = Boolean(inProgress);
    turn.hidden = !inProgress || fight.separated;
    separation.hidden = !inProgress || !fight.separated;
    encounterHelp.hidden = !encounter.value;
    for (const field of overlay.querySelectorAll('.bsim-col-left input,.bsim-col-left select,.bsim-col-left button')) {
      field.disabled = locked;
    }
    syncTurn(fight);

    report.replaceChildren();
    if (!fight) ui.text(report, ui.tr('ready'));
    if (fight) {
      for (const side of sides) {
        const ship = fight[side];
        ui.text(report, roster[side].title, 'h4').className = 'bsim-side-title';
        ui.text(report, ui.tr('skill') + ' ' + currentAerialSkill(ship) + ' · ' + ui.tr('endurance') + ' ' + ship.endurance);
        ui.text(report, areas.map(area => ui.tr(area) + ' ' + ship.boxes[area]).join(' · '));
      }
      if (fight.result) decorateOutcome(ui.text(report, ui.tr(fight.reason === 'escape' ? 'escape_' + fight.result : fight.result)), fight.result);
      else ui.text(report, ui.tr(fight.separated ? 'separated' : 'round') + (fight.separated ? '' : ' ' + fight.round));
      const log = document.createElement('div'); log.className = 'bsim-log'; report.append(log);
      for (const event of [...fight.log].reverse()) {
        const label = event.side ? roster[event.side].title + ' · ' : '';
        const detail = event.damage
          ? Object.entries(event.damage).filter(([, amount]) => amount > 0).map(([area, amount]) => ui.tr(area) + ' −' + amount).join(' · ')
          : event.name ? event.name + ' · ' + event.effect : ui.tr(event.type);
        const line = ui.text(log, ui.tr('round') + ' ' + event.round + ' · ' + label + detail);
        line.className = ['wing_fire', 'hull_fire'].includes(event.type) ? 'bsim-log-danger'
          : event.damage || event.name ? (event.side === 'player' ? 'bsim-log-success' : 'bsim-log-danger') : 'bsim-log-accent';
      }
    }
    history.parentElement.hidden = !state?.history?.length;
    renderHistory(history, [...(state?.history ?? [])].reverse(), row => row.enemy + ' · ' + ui.tr(row.outcome));
  }

  function init() {
    if (overlay) return;
    const roster = getRoster();
    overlay = document.createElement('div'); overlay.className = 'inv-overlay'; overlay.id = stateKey + '-overlay';
    overlay.innerHTML = '<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title"></span><button type="button" class="inv-close-btn">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"></div><div class="bsim-col bsim-col-right"></div></div></div>';
    const context = getContext();
    overlay.querySelector('.inv-modal-title').textContent = context.t(i18nPrefix + '.title');
    const closeButton = overlay.querySelector('.inv-close-btn');
    closeButton.setAttribute('aria-label', context.t('btn.close'));
    closeButton.addEventListener('click', close);
    const left = overlay.querySelector('.bsim-col-left'), right = overlay.querySelector('.bsim-col-right');
    report = document.createElement('div'); report.className = 'bsim-report'; right.append(report);
    const past = ui.group(right, 'history'); past.className = 'bsim-report';
    history = document.createElement('div'); history.className = 'bsim-history-list'; past.append(history);

    setup = document.createElement('div'); left.append(setup);
    encounter = ui.field(setup, 'encounter', { entries: [['', ui.tr('free')], [roster.encounter.section, roster.encounter.name + ' · ' + roster.encounter.section]] });
    encounterHelp = ui.text(setup, ui.tr('soloHelp'));
    encounter.addEventListener('change', () => { encounterHelp.hidden = !encounter.value; });
    setupFields = Object.fromEntries(sides.map(side => [side, makeSetup(setup, side, roster[side])]));
    ui.button(setup, 'start', () => change(state => {
      if (state.fight && !state.fight.result) return;
      const input = Object.fromEntries(sides.map(side => {
        const fields = setupFields[side];
        return [side, { skill: ui.number(fields.skill), endurance: ui.number(fields.endurance),
          boxes: Object.fromEntries(areas.map(area => [area, ui.number(fields.boxes[area])])) }];
      }));
      state.fight = startAerialDuel(roster.player, roster.opponent, input);
      resetTurn();
    }));

    turn = document.createElement('div'); left.append(turn);
    ui.text(turn, ui.tr('roundHelp'));
    turnFields = Object.fromEntries(sides.map(side => [side, makeTurn(turn, side)]));
    callers = { player: number(turn, 'playerCall', '', 1, 10), opponent: number(turn, 'opponentCall', '', 1, 10) };
    separateAt = ui.field(turn, 'separateAt', { entries: [['', ui.tr('inRange')], ...labels(['mid', 'end'])] });
    turn.addEventListener('input', () => syncTurn());
    turn.addEventListener('change', () => syncTurn());
    ui.button(turn, 'resolve', () => change(state => {
      state.fight = resolveAerialRound(roster.player, roster.opponent, state.fight, readTurn());
      resetTurn();
    }));

    separation = document.createElement('div'); left.append(separation);
    ui.text(separation, ui.tr('separationHelp'));
    decisions = Object.fromEntries(sides.map(side => [side, ui.field(separation, side, { entries: labels(['restart', 'escape']) })]));
    ui.button(separation, 'decide', () => change(state => {
      state.fight = decideAerialSeparation(state.fight, {
        player: decisions.player.value === 'escape', opponent: decisions.opponent.value === 'escape',
      });
    }));
    for (const form of [turn, separation]) ui.button(form, 'cancel', () => {
      const run = matchingRun(), fight = activeFight();
      getContext().showConfirm(ui.tr('cancelConfirm'), () => {
        if (matchingRun() === run && activeFight() === fight) change(state => { state.fight = null; });
      });
    });

    document.body.append(overlay);
    launcher = document.createElement('button'); launcher.id = stateKey + '-btn'; launcher.style.display = 'none';
    launcher.innerHTML = context.shortcutLabel(context.t('battlesim.title')); context.getPlayBtnRow().append(launcher);
    const open = () => { if (matchingRun()) { render(); overlay.classList.add('active'); } };
    launcher.addEventListener('click', open);
    context.registerPanelShortcut('KeyS', { getButton: () => launcher, getOverlay: () => overlay,
      otherOverlayIds: context.ALL_PANEL_OVERLAY_IDS.filter(key => key !== overlay.id), open, close });
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    overlay.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
  }

  function setVisible(visible) {
    if (launcher) launcher.style.display = visible ? '' : 'none';
    if (!visible) close();
  }
  return { init, render, setVisible };
}
