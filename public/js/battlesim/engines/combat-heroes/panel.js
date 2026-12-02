import { createD20Forms } from '../d20/forms.js';
import { createOpponentEditor } from '../../opponents.js';
import { decorateOutcome, renderHistory } from '../../outcome.js';
import { newDuel, resolveExchange, selectWeapon } from './duel.js';

const sides = ['player', 'opponent'];
const sharedWeapons = ['dagger', 'bow', 'unarmed'];

export function createCombatHeroesPanel(getContext, { definition, getRules, getOpponentRules }) {
  const ctx = () => getContext();
  const ui = createD20Forms(document, definition.stateKey, key => ctx().t('combatHeroes.' + key));
  const choices = keys => keys.map(key => [key, ui.tr(key)]);
  const playerWeapons = [definition.weapon, ...sharedWeapons];
  const opponentWeapons = [definition.opponentWeapon, ...sharedWeapons];
  const number = (parent, key, value, min = 0, max = 999, optional = false) =>
    ui.field(parent, key, { type: 'number', value, min, max, optional });
  let overlay, launcher, setup, fightControls, report, historyList, currentRun;
  let playerSetup, opponents, start, phase, approach, capture, actionInputs;
  const close = () => overlay?.classList.remove('active');

  function runForBook() {
    const { run, bookId } = ctx();
    return Number(bookId) === definition.id ? run : null;
  }

  function change(update) {
    const run = runForBook();
    if (!run || run !== currentRun || ctx().readOnly) return;
    const original = run[definition.stateKey];
    if (original && original.rulesVersion !== 1) return;
    try {
      const state = structuredClone(original ?? { rulesVersion: 1, fight: null, history: [] });
      update(state);
      if (runForBook() !== run || run[definition.stateKey] !== original) return;
      const fight = state.fight;
      if (fight?.result && !fight.recorded && ['win', 'loss'].includes(fight.result)
          && fight.log.some(event => ['hit', 'miss', 'critical'].includes(event.type))) {
        fight.recorded = true;
        state.history.push({ enemy: fight.opponent.name, outcome: fight.result,
          ts: Math.max(Date.now(), (state.history.at(-1)?.ts ?? 0) + 1) });
      }
      state.history = state.history.slice(-200);
      run[definition.stateKey] = state;
      ctx().saveState();
      render();
    } catch (error) {
      const message = ui.tr(error.message);
      ctx().showAlert(message === 'combatHeroes.' + error.message ? ui.tr('invalid') : message);
    }
  }

  function makeActionInputs(parent, side) {
    const group = ui.group(parent, side, side === 'player');
    return {
      attack: ui.checkbox(group, 'attack', side === 'player'),
      call: number(group, 'call', '', 1, 10),
      answer: number(group, 'answer', '', 1, 10),
      critical1: number(group, 'critical1', '', 1, 10, true),
      critical2: number(group, 'critical2', '', 1, 10, true),
      ambushed: ui.checkbox(group, 'ambushed'),
      unaware: ui.checkbox(group, 'unaware'),
      range: number(group, 'range', 1, 1, 3),
      obstruction: ui.checkbox(group, 'obstruction'),
      stayedStill: ui.checkbox(group, 'stayedStill'),
      hidden: ui.checkbox(group, 'hiding'),
      load: ui.checkbox(group, 'loadBow'),
      weapon: ui.field(group, 'nextWeapon', {
        entries: [['', ui.tr('keepWeapon')], ...choices(side === 'player' ? playerWeapons : opponentWeapons)],
      }),
    };
  }

  function syncPhase(fight) {
    const bow = phase.value === 'bow';
    approach.parentElement.hidden = bow;
    capture.parentElement.hidden = bow || fight?.closeStarted;
    for (const field of Object.values(actionInputs)) {
      for (const key of ['range', 'obstruction', 'stayedStill', 'hidden', 'load']) field[key].parentElement.hidden = !bow;
      field.ambushed.parentElement.hidden = bow;
    }
  }

  function planFor(fight) {
    const bow = phase.value === 'bow';
    const first = !fight.closeStarted;
    const plan = { phase: phase.value, entry: approach.value, capture: bow || !first ? '' : capture.value };
    for (const side of sides) {
      const field = actionInputs[side];
      const attack = field.attack.checked;
      if (field.weapon.value) selectWeapon(fight, side, field.weapon.value);
      plan[side] = {
        attack, call: attack ? ui.number(field.call) : null, answer: attack ? ui.number(field.answer) : null,
        critical1: ui.number(field.critical1, true), critical2: ui.number(field.critical2, true),
        ambushed: !bow && field.ambushed.checked, unaware: field.unaware.checked,
        range: bow ? ui.number(field.range) : 1, obstruction: bow && field.obstruction.checked,
        stayedStill: bow && field.stayedStill.checked, hidden: bow && field.hidden.checked,
        load: bow && !attack && field.load.checked,
      };
    }
    return plan;
  }

  function render() {
    if (!overlay) return;
    const run = runForBook();
    if (!run) { currentRun = null; close(); return; }
    const state = run[definition.stateKey];
    const fight = state?.fight;
    if (run !== currentRun) {
      resetSetup();
      if (fight) {
        playerSetup.skill.value = fight.player.initialSkill;
        playerSetup.endurance.value = fight.player.startingEndurance;
        playerSetup.arrows.value = fight.player.initialArrows;
        opponents.set([{ ...fight.opponent, skill: fight.opponent.initialSkill,
          endurance: fight.opponent.startingEndurance, arrows: fight.opponent.initialArrows }]);
      }
    }
    currentRun = run;
    const active = Boolean(fight && !fight.result);
    const locked = ctx().readOnly;
    setup.hidden = active;
    start.disabled = active || locked;
    opponents.lock(active || locked);
    fightControls.hidden = !active;
    syncPhase(fight);

    report.replaceChildren();
    if (!fight) ui.text(report, ui.tr('ready'));
    if (fight) {
      for (const side of sides) {
        const fighter = fight[side];
        ui.text(report, fighter.name + ' · ' + ui.tr('skill') + ' ' + fighter.skill + ' · '
          + ui.tr('endurance') + ' ' + fighter.endurance, 'h4').className = 'bsim-side-title';
        ui.text(report, ui.tr(fighter.weapon) + ' · ' + ui.tr('arrows') + ' ' + fighter.arrows
          + (fighter.weapon === 'bow' ? ' · ' + ui.tr(fighter.loaded ? 'loaded' : 'unloaded') : ''));
      }
      if (fight.result) decorateOutcome(ui.text(report, ui.tr(fight.captured ? 'captured_' + fight.result : fight.result)), fight.result);
      else ui.text(report, ui.tr('round') + ' ' + fight.round);
      const log = document.createElement('div'); log.className = 'bsim-log'; report.append(log);
      for (const event of [...fight.log].reverse()) {
        const details = event.injury ? event.injury + ' · ' + event.effect
          : event.damage ? ui.tr('damage') + ' ' + event.damage : ui.tr(event.type);
        const line = ui.text(log, ui.tr('round') + ' ' + event.round + ' · ' + fight[event.side].name + ' · ' + details);
        line.className = event.damage || event.injury
          ? (event.side === 'player' ? 'bsim-log-success' : 'bsim-log-danger') : 'bsim-log-accent';
      }
    }
    historyList.parentElement.hidden = !state?.history?.length;
    renderHistory(historyList, [...(state?.history ?? [])].reverse(), e => e.enemy + ' · ' + ui.tr(e.outcome));
  }

  function resetSetup() {
    const rules = getRules();
    playerSetup.skill.value = rules.startingValues.combatSkill;
    playerSetup.endurance.value = rules.startingValues.endurance;
    playerSetup.arrows.value = rules.startingValues.arrows;
    playerSetup.weapon.value = definition.weapon;
    opponents.set(rules.opponents.map(enemy => ({ ...enemy, skill: enemy.combatSkill, weapon: definition.opponentWeapon })));
    phase.value = 'close';
    approach.value = 'both';
    capture.value = '';
  }

  function init() {
    if (overlay) return;
    const rules = getRules();
    overlay = document.createElement('div'); overlay.id = definition.stateKey + '-overlay'; overlay.className = 'inv-overlay';
    overlay.innerHTML = '<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title"></span><button type="button" class="inv-close-btn">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"></div><div class="bsim-col bsim-col-right"></div></div></div>';
    overlay.querySelector('.inv-modal-title').textContent = ctx().t(definition.i18nPrefix + '.title');
    const closer = overlay.querySelector('.inv-close-btn');
    closer.setAttribute('aria-label', ctx().t('btn.close')); closer.addEventListener('click', close);
    const left = overlay.querySelector('.bsim-col-left'), right = overlay.querySelector('.bsim-col-right');
    report = document.createElement('div'); report.className = 'bsim-report'; right.append(report);
    const history = ui.group(right, 'history'); history.className = 'bsim-report';
    historyList = document.createElement('div'); historyList.className = 'bsim-history-list'; history.append(historyList);
    ui.text(left, ui.tr('rules'));
    setup = document.createElement('div'); left.append(setup);
    const player = ui.group(setup, 'player', true);
    playerSetup = {
      skill: number(player, 'skill', rules.startingValues.combatSkill),
      endurance: number(player, 'endurance', rules.startingValues.endurance, 1),
      arrows: number(player, 'arrows', rules.startingValues.arrows, 0, 6),
      weapon: ui.field(player, 'weapon', { entries: choices(playerWeapons) }),
    };
    opponents = createOpponentEditor({ document, id: definition.stateKey, t: ctx().t,
      presets: rules.opponents.map(enemy => ({ ...enemy, skill: enemy.combatSkill, weapon: definition.opponentWeapon })),
      fields: [
        { key: 'skill', label: ui.tr('skill'), min: 0, max: 999, defaultValue: rules.startingValues.combatSkill },
        { key: 'endurance', label: ui.tr('endurance'), min: 1, max: 999, defaultValue: rules.startingValues.endurance },
        { key: 'arrows', label: ui.tr('arrows'), min: 0, max: 6, defaultValue: rules.startingValues.arrows },
        { key: 'weapon', label: ui.tr('weapon'), options: opponentWeapons.map(value => ({ value, label: ui.tr(value) })), defaultValue: definition.opponentWeapon },
      ],
    });
    opponents.fixCount(true); setup.append(opponents.element);
    start = ui.button(setup, 'start', () => change(state => {
      if (state.fight && !state.fight.result) return;
      const [enemy] = opponents.read();
      const fighter = (name, skill, endurance, arrows, weapon) => ({ name, skill, endurance, startingEndurance: endurance,
        initialSkill: skill, arrows, initialArrows: arrows, weapon });
      state.fight = newDuel(fighter(definition.title, ui.number(playerSetup.skill), ui.number(playerSetup.endurance),
        ui.number(playerSetup.arrows), playerSetup.weapon.value),
      fighter(enemy.displayName || ui.tr('opponent'), Number(enemy.skill), Number(enemy.endurance), Number(enemy.arrows), enemy.weapon));
      state.fight.useCompanionTables = Boolean(getOpponentRules());
    }));
    fightControls = document.createElement('div'); left.append(fightControls);
    phase = ui.field(fightControls, 'phase', { entries: [['close', ui.tr('close')], ['bow', ui.tr('bow_phase')]] });
    approach = ui.field(fightControls, 'approach', { entries: choices(['both', ...sides]) });
    capture = ui.field(fightControls, 'capture', { entries: [['', ui.tr('none')], ...choices(sides)] });
    actionInputs = Object.fromEntries(sides.map(side => [side, makeActionInputs(fightControls, side)]));
    phase.addEventListener('change', () => syncPhase(runForBook()?.[definition.stateKey]?.fight));
    ui.button(fightControls, 'resolve', () => change(state => {
      if (!state.fight || state.fight.result) return;
      const opponentRules = state.fight.useCompanionTables ? getOpponentRules() : undefined;
      if (state.fight.useCompanionTables && !opponentRules) throw new RangeError('missing_companion_tables');
      state.fight = resolveExchange(getRules(), state.fight, planFor(state.fight), opponentRules);
      for (const controls of Object.values(actionInputs)) {
        controls.call.value = controls.answer.value = controls.critical1.value = controls.critical2.value = controls.weapon.value = '';
        controls.load.checked = false;
      }
    }));
    ui.button(fightControls, 'surrender', () => {
      const run = currentRun;
      const fight = run?.[definition.stateKey]?.fight;
      ctx().showConfirm(ui.tr('surrenderConfirm'), () => {
        if (runForBook() === run && run?.[definition.stateKey]?.fight === fight) change(state => { state.fight.result = 'loss'; });
      });
    });
    ui.button(fightControls, 'cancel', () => {
      const run = currentRun;
      const fight = run?.[definition.stateKey]?.fight;
      ctx().showConfirm(ui.tr('cancelConfirm'), () => {
        if (runForBook() === run && run?.[definition.stateKey]?.fight === fight) change(state => { state.fight = null; });
      });
    });
    document.body.append(overlay);
    launcher = document.createElement('button'); launcher.id = definition.stateKey + '-btn'; launcher.style.display = 'none';
    launcher.innerHTML = ctx().shortcutLabel(ctx().t('battlesim.title')); ctx().getPlayBtnRow().append(launcher);
    const open = () => { if (runForBook()) { render(); overlay.classList.add('active'); } };
    launcher.addEventListener('click', open);
    ctx().registerPanelShortcut('KeyS', { getButton: () => launcher, getOverlay: () => overlay,
      otherOverlayIds: ctx().ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close });
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    overlay.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
  }

  function setVisible(visible) {
    if (launcher) launcher.style.display = visible ? '' : 'none';
    if (!visible) close();
  }
  return { init, render, setVisible };
}
