import { createD20Forms } from '../d20/forms.js';
import { createOpponentEditor } from '../../opponents.js';
import { decorateOutcome, renderHistory } from '../../outcome.js';
import { prepareBattleSimLayout } from '../../layout.js';
import {
  castleAttacks, castleTargets, createCastleFight, resolveCastleInitiative,
  rollCastleLife, rollCastleRound, rollCastleWaves,
} from './castle-of-darkness.js';

const fields = {
  life: { min: 1 }, maxLife: { min: 1 }, hit: { min: 2, max: 12, value: 7 },
  bonus: { value: 0 }, armour: { value: 0 }, permanent: { max: 10, value: 0 },
  boltsRight: { max: 5, value: 0 }, boltsLeft: { max: 5, value: 0 }, fireballs: { max: 2, value: 0 },
};

const defaultOpponent = { displayName: '', life: '', hit: 7, bonus: 0, armour: 0 };
const emptyState = () => ({ rulesVersion: 1, player: null, opponents: [defaultOpponent], fight: null, history: [], log: [] });

export function createCastlePanel({ document, definition, t, getRoster, getRun, isReadOnly, getBookId,
  getButtonRow, registerShortcut, saveState, showAlert, showConfirm }) {
  const { stateKey, overlayKey: id = stateKey, language = 'en' } = definition;
  const tr = (key, params) => t(definition.i18nPrefix + '.' + key, params);
  const ui = createD20Forms(document, id, tr);
  const inputs = {};
  const roster = getRoster();
  const bySection = new Map(roster.map(entry => [entry.section, entry]));
  const name = enemy => enemy.names?.[language] ?? enemy.name ?? tr('opponent');
  const label = entry => entry.section === 'opening' ? name(entry)
    : name(entry) + ' · ' + (entry.dream ? tr('dream', { number: entry.section.split('-')[1] }) : '§' + entry.section);
  const getCurrentRun = () => Number(getBookId()) === definition.id ? getRun() : null;
  let overlay, launcher, right, controls, start, cancel, generateLife, notes, editor, presetStats,
    encounter, situation, readonlyNote, targetChoice, attackChoice, renderedRun, renderedFight;

  function drawPresets(preferredSituation = situation.value) {
    const entry = bySection.get(encounter.value);
    situation.replaceChildren(...(entry?.variants ?? []).map(variant => {
      const option = document.createElement('option');
      option.value = variant.id;
      option.textContent = variant.label[language];
      return option;
    }));
    if ([...situation.options].some(option => option.value === preferredSituation)) situation.value = preferredSituation;
    situation.closest('label').hidden = !entry?.variants?.length;
    editor.element.hidden = Boolean(entry);
    const rules = entry?.variants?.find(variant => variant.id === situation.value)?.rules;
    const first = rules?.first ?? entry?.first;
    const hit = rules?.playerHit ?? entry?.playerHit;
    const summary = entry?.enemies.map((enemy, index) => {
      const life = enemy.life ?? '–';
      const combat = tr('enemyStats', { life, hit: enemy.hit ?? '–', bonus: enemy.bonus ?? '–', armour: enemy.armour ?? '–' });
      return tr('foeSummary', { enemy: targetName(enemy, index, entry.enemies.length), stats: combat });
    });
    presetStats.replaceChildren(...(summary ?? []).map(line => Object.assign(document.createElement('p'), { textContent: line })));
    const mechanicalNotes = [first && tr('first.' + first), hit && tr('requiredHit', { hit })].filter(Boolean);
    notes.textContent = entry?.notes?.[language] ?? mechanicalNotes.join(' ');
  }

  function targetName(foe, index, count) {
    return count > 1 ? tr('numberedFoe', { name: name(foe), ordinal: index + 1 }) : name(foe);
  }

  function readPlayer() {
    return Object.fromEntries(Object.entries(inputs).map(([key, input]) => [
      key, input.type === 'checkbox' ? input.checked : ui.number(input),
    ]));
  }

  function save(expected, action) {
    const run = getCurrentRun();
    if (!run || run !== expected || isReadOnly()) return;
    try {
      const previous = run[stateKey] ?? emptyState();
      const state = structuredClone(previous);
      if (!action(state)) return;
      if (state.fight) state.log = [...(state.log ?? []), ...state.fight.events].slice(-150);
      if (state.fight && state.fight.status !== 'fighting' && !state.fight.recorded) {
        const { status, rounds, spec } = state.fight;
        if (status === 'win' || status === 'loss') {
          state.history = [...state.history.slice(-199), {
            outcome: status, rounds, section: spec.section, enemy: name(spec),
            ts: Math.max(Date.now(), (state.history.at(-1)?.ts ?? 0) + 1),
          }];
        }
        state.fight.recorded = true;
      }
      if (state.fight) state.player = state.fight.player;
      if (getCurrentRun() !== run || isReadOnly()) return;
      run[stateKey] = state;
      saveState();
      render();
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      showAlert(tr('invalid'));
    }
  }

  function begin() {
    save(renderedRun, state => {
      if (state.fight?.status === 'fighting') return false;
      const preset = bySection.get(encounter.value);
      let spec = preset;
      if (!spec) {
        const enemies = editor.read().map(({ displayName, life, hit, bonus, armour }) => ({
          name: displayName || tr('opponent'), life, hit, bonus, armour,
        }));
        spec = { section: '0', name: enemies.map(name).join(' / '), enemies };
        state.opponents = editor.snapshot();
      }
      const player = readPlayer();
      state.fight = createCastleFight(spec, player, situation.value);
      state.log = [];
      return true;
    });
  }

  function report(fight, history, log) {
    right.replaceChildren();
    if (fight) {
      ui.text(right, name(fight.spec), 'h3');
      ui.text(right, tr('lifeStatus', { life: fight.player.life, max: fight.player.maxLife }));
      if (fight.spec.lossLimit) ui.text(right, tr('lossStatus', { player: fight.playerLoss, enemy: fight.enemyLoss }));
      for (const [index, foe] of fight.foes.entries()) {
        const tag = foe.defeated ? tr('defeated') : (foe.life ?? tr('noLife'));
        ui.text(right, tr('foeLife', { name: targetName(foe, index, fight.foes.length), life: tag }));
      }
      for (const event of log ?? fight.events) {
        const foe = fight.foes[event.index];
        const params = {
          ...event, roll: event.roll ?? tr('automatic'), enemy: foe && targetName(foe, event.index, fight.foes.length),
          attack: event.attack && tr('attack.' + event.attack),
        };
        const key = ['player', 'enemy', 'enemyBolt', 'opening'].includes(event.kind)
          ? event.kind + (event.hit ? 'Hit' : 'Miss')
          : event.kind === 'result' ? event.status : event.kind;
        const row = ui.text(right, tr('log.' + key, params));
        if (event.kind === 'result') decorateOutcome(row, event.status);
        else if (event.kind === 'player' && event.hit) row.classList.add('bsim-log-success');
        else if (event.damage && event.kind !== 'player') row.classList.add('bsim-log-danger');
      }
    }
    if (history.length) {
      ui.text(right, tr('history'), 'h3');
      const holder = document.createElement('div');
      right.append(holder);
      renderHistory(holder, history.slice(-12).reverse(), entry =>
        tr('historyEntry', { ...entry, outcome: tr('log.' + entry.outcome) }));
    }
  }

  function fightControls(fight) {
    const target = targetChoice?.value;
    const attack = attackChoice?.value;
    targetChoice = attackChoice = null;
    controls.replaceChildren();
    if (fight?.status !== 'fighting') return;
    const run = renderedRun;
    if (fight.spec.waveDuel) {
      ui.button(controls, 'waves', () => save(run, state => state.fight?.status === 'fighting' && rollCastleWaves(state.fight)));
      return;
    }
    if (!fight.first) {
      ui.button(controls, 'initiative', () => save(run, state => {
        if (state.fight?.status !== 'fighting' || state.fight.first) return false;
        state.fight.events = [];
        resolveCastleInitiative(state.fight);
        return true;
      }));
      return;
    }
    const targets = castleTargets(fight);
    const attacks = castleAttacks(fight);
    targetChoice = ui.field(controls, 'target', { entries: targets.map(({ foe, index }) => [
      index, targetName(foe, index, fight.foes.length),
    ]) });
    attackChoice = ui.field(controls, 'action', { entries: attacks.map(key => [key, tr('attack.' + key)]) });
    if (targets.some(entry => String(entry.index) === target)) targetChoice.value = target;
    if (attacks.includes(attack)) attackChoice.value = attack;
    ui.button(controls, 'round', () => save(run, state =>
      state.fight?.status === 'fighting' && rollCastleRound(state.fight, Number(targetChoice.value), attackChoice.value)));
  }

  function render() {
    if (!overlay) return;
    const run = getCurrentRun();
    const state = run?.[stateKey] ?? emptyState();
    const readOnly = !run || isReadOnly();
    const busy = state.fight?.status === 'fighting';
    const changedRun = run !== renderedRun;
    if (changedRun || renderedFight !== state.fight) {
      renderedRun = run;
      renderedFight = state.fight;
      if (changedRun) {
        encounter.value = bySection.has(state.fight?.spec.section) ? state.fight.spec.section : '0';
        editor.set(state.opponents);
      }
      const player = state.player ?? {};
      for (const [key, input] of Object.entries(inputs)) {
        if (input.type === 'checkbox') input.checked = !!player[key];
        else input.value = player[key] ?? fields[key].value ?? '';
      }
      drawPresets(state.fight?.situation ?? situation.value);
      fightControls(state.fight);
    }
    for (const input of Object.values(inputs)) input.disabled = busy;
    encounter.disabled = situation.disabled = busy;
    editor.lock(busy);
    start.disabled = generateLife.disabled = busy;
    cancel.disabled = !busy;
    readonlyNote.hidden = !readOnly;
    report(state.fight, state.history, state.log);
    prepareBattleSimLayout(overlay);
  }

  const close = () => overlay?.classList.remove('active');
  function open() {
    render();
    overlay.classList.add('active');
    prepareBattleSimLayout(overlay);
  }

  function init() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = id + '-overlay';
    overlay.className = 'inv-overlay';
    overlay.innerHTML = '<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title"></span><button type="button" class="inv-close-btn">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"></div><div class="bsim-col bsim-col-right"></div></div></div>';
    overlay.querySelector('.inv-modal-title').textContent = tr('title');
    const closer = overlay.querySelector('.inv-close-btn');
    closer.setAttribute('aria-label', t('btn.close'));
    closer.addEventListener('click', close);
    const left = overlay.querySelector('.bsim-col-left');
    right = document.createElement('div');
    right.className = 'bsim-report';
    overlay.querySelector('.bsim-col-right').append(right);
    readonlyNote = ui.text(left, t('battlesim.no_active_playthrough'));
    const stats = ui.group(left, 'character', true);
    for (const key of ['life', 'maxLife', 'hit', 'bonus', 'armour']) {
      inputs[key] = ui.field(stats, key, { type: 'number', ...fields[key] });
    }
    inputs.swordDrawn = ui.checkbox(stats, 'swordDrawn');
    inputs.slowed = ui.checkbox(stats, 'slowed');
    const gear = ui.group(stats, 'gear');
    for (const key of ['boltsRight', 'boltsLeft', 'fireballs', 'permanent']) {
      inputs[key] = ui.field(gear, key, { type: 'number', ...fields[key] });
    }
    generateLife = ui.button(stats, 'rollLife', () => {
      try {
        const { life } = rollCastleLife(ui.number(inputs.permanent));
        inputs.life.value = inputs.maxLife.value = life;
      } catch {
        showAlert(tr('invalid'));
      }
    });
    encounter = ui.field(left, 'encounter', { entries: [['0', tr('custom')], ...roster.map(entry => [entry.section, label(entry)])] });
    situation = ui.field(left, 'situation', { entries: [] });
    notes = ui.text(left, '');
    presetStats = document.createElement('div');
    left.append(presetStats);
    const opponentFields = ['life', 'hit', 'bonus', 'armour'].map(key => ({
      ...fields[key], key, label: tr(key), defaultValue: defaultOpponent[key],
    }));
    editor = createOpponentEditor({ document, id, t, language, fields: opponentFields,
      presets: roster.flatMap(entry => entry.enemies.filter(foe => foe.life !== null && foe.hit !== null)
        .map(foe => ({ ...foe, displayName: label(entry) }))) });
    left.append(editor.element);
    editor.set([defaultOpponent]);
    encounter.addEventListener('change', () => {
      drawPresets('');
      prepareBattleSimLayout(overlay);
    });
    situation.addEventListener('change', () => drawPresets());
    start = ui.button(left, 'start', begin);
    controls = document.createElement('div');
    left.append(controls);
    cancel = ui.button(left, 'cancel', () => {
      const run = renderedRun;
      const fight = run?.[stateKey]?.fight;
      if (fight?.status !== 'fighting') return;
      showConfirm(tr('cancelConfirm'), () => {
        if (run[stateKey]?.fight !== fight) return;
        save(run, state => { state.fight = null; return true; });
      });
    });
    document.body.append(overlay);
    if (!definition.externalLauncher) {
      launcher = document.createElement('button');
      launcher.id = id + '-btn';
      launcher.style.display = 'none';
      getButtonRow().append(launcher);
      launcher.addEventListener('click', open);
      registerShortcut({ button: launcher, overlay, open, close });
    }
    let backdrop = false;
    overlay.addEventListener('mousedown', event => { backdrop = event.target === overlay; });
    overlay.addEventListener('click', event => { if (backdrop && event.target === overlay) close(); });
    overlay.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
  }

  return {
    init, render, open, close, getOverlay: () => overlay,
    setVisible(value) {
      if (launcher) launcher.style.display = value ? '' : 'none';
      if (!value) close();
    },
  };
}
