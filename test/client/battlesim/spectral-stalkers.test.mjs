import test from 'node:test';
import assert from 'node:assert/strict';
import { createCombat } from '../../../public/js/battlesim/books/241/combat.js';
import { createState, isSpectralFightActive, setupSpectralEncounter } from '../../../public/js/battlesim/books/241/state.js';

function battle(rule, options = {}) {
  const run = { sim241: { unchanged: true } };
  const rolls = [];
  const d6 = [];
  const context = {
    MAX_PROVISIONS: 2, stateKey: 'sim4219', currentPlaythrough: () => run,
    t: key => key, escapeHtml: value => value, saveState() {}, _renderAll() {},
  };
  Object.assign(context, createState(() => context), createCombat(() => context));
  Object.assign(context, {
    _roll2d6: () => {
      assert.ok(rolls.length, 'unexpected opposed or Luck roll');
      return rolls.shift();
    },
    _roll1d6: () => {
      assert.ok(d6.length, 'unexpected attacker or impact roll');
      return d6.shift();
    },
  });
  const state = context._data();
  state.rolled = true;
  Object.assign(state.player, { skill: 8, skillInitial: 8, stamina: 20, staminaInitial: 20, luck: 9, luckInitial: 9 });
  const { roster = [{ name: 'Foe', attack: 7, hp: 11 }], ...parameters } = options;
  setupSpectralEncounter(state, { stats: { spectralEncounter: { rule, roster, ...parameters } } });
  assert.deepEqual(run.sim241, { unchanged: true });
  return { state, context, rolls, d6 };
}

test('Silica Serpent rolls a separate acid exchange and stops after the printed round limit', () => {
  const { state, context, rolls } = battle('acid', { roundLimit: 4 });
  for (let i = 0; i < 4; i++) {
    rolls.push(3, 5, 3, 5);
    context._runRound();
  }
  assert.equal(state.player.stamina, 4);
  assert.equal(state.enemy.stamina, 11);
  assert.equal(state.result, 'stopped');
  assert.equal(state.history.length, 0);
  assert.equal(isSpectralFightActive(state), false);
  context._runRound();
  assert.equal(state.roundsThisBattle, 4);
});

test('Serpent Luck spends one point per attempt and a failure preserves the live encounter', () => {
  const { state, context, rolls } = battle('acid', { roundLimit: 4 });
  rolls.push(10, 7);
  context._useSerpentLuck();
  assert.equal(state.player.luck, 8);
  assert.equal(state.result, null);
  context._useSerpentLuck();
  assert.equal(state.player.luck, 7);
  assert.equal(state.result, 'stopped');
  assert.equal(state.enemy.stamina, 11);
});

test('the sandsnake coiling tie reduces Skill before the four-point fang wound', () => {
  const { state, context, rolls } = battle('sandsnake');
  rolls.push(4, 5, 5, 5);
  context._runRound();
  assert.equal(state.player.skill, 6);
  assert.equal(state.player.stamina, 16);
  assert.equal(state.pendingLuck, 'enemy-hit');
});

test('the Mantir tail waits until the first wound and Luck are resolved, and the duel is nonfatal', () => {
  const { state, context, rolls } = battle('mantir');
  rolls.push(6, 3);
  context._runRound();
  assert.equal(state.pendingLuck, 'player-hit');
  assert.equal(state.pendingExchange.phase, 'tail_roll');
  rolls.push(5);
  context._testLuck();
  assert.equal(state.enemy.stamina, 7);
  assert.equal(state.result, 'win');
  assert.equal(state.pendingExchange, null);
  assert.equal(state.history.length, 1);
});

test('the Feliti keep each attacker’s wounds and stop at the first defeat', () => {
  const roster = [{ name: 'First', attack: 5, hp: 3 }, { name: 'Second', attack: 4, hp: 5 }, { name: 'Third', attack: 6, hp: 5 }];
  const { state, context, rolls, d6 } = battle('feliti', { roster, roundLimit: 4 });
  d6.push(1, 4, 2);
  for (let i = 0; i < 3; i++) {
    rolls.push(8, 3);
    context._runRound();
    context._skipLuck();
  }
  assert.equal(state.result, 'win');
  assert.equal(state.enemy.name, 'First');
  assert.equal(state.opponents[1].stamina, 3);
  assert.equal(state.opponents[2].stamina, 5);
});

test('a sequential combat advances opponents and keeps its total round limit', () => {
  const roster = [{ name: 'First', attack: 5, hp: 2 }, { name: 'Second', attack: 6, hp: 5 }];
  const { state, context, rolls } = battle('sequential', { roster, roundLimit: 2 });
  rolls.push(7, 2, 4, 6);
  context._runRound();
  assert.equal(state.enemy.name, 'Second');
  assert.equal(state.enemy.stamina, 5);
  context._runRound();
  assert.equal(state.enemy.stamina, 5);
  assert.equal(state.roundsThisBattle, 2);
  assert.equal(state.result, 'stopped');
});

test('the Logic Dog and Grappler can fight without invented Stamina', () => {
  const dog = battle('logic-dog', { roundLimit: 3, roster: [{ name: 'Dog', attack: 10, hp: null }] });
  dog.rolls.push(6, 7, 6, 7, 6, 7);
  for (let i = 0; i < 3; i++) {
    dog.context._runRound();
    dog.context._skipLuck();
  }
  assert.equal(dog.state.player.stamina, 14);
  assert.equal(dog.state.result, 'stopped');
  const robot = battle('grappler', { roster: [{ name: 'Robot', attack: 10, hp: null }] });
  robot.rolls.push(9, 2, 2, 10, 9, 2);
  robot.d6.push(5, 3);
  robot.context._runRound();
  assert.equal(robot.state.enemy.skill, 7);
  robot.context._runRound();
  assert.equal(robot.state.player.skill, 6);
  assert.equal(robot.state.player.stamina, 20);
  assert.equal(isSpectralFightActive(robot.state), true);
  robot.context._runRound();
  assert.equal(robot.state.enemy.skill, 7);
});

test('Necromon can end combat with his gaze or wound a retreating player', () => {
  const watched = battle('necromon', { roundLimit: 2 });
  watched.rolls.push(6, 7, 9);
  watched.context._runRound();
  assert.equal(watched.state.result, 'stopped');
  assert.equal(watched.state.roundsThisBattle, 1);
  const survived = battle('necromon', { roundLimit: 2 });
  survived.rolls.push(6, 7, 3, 6, 7, 3);
  survived.context._runRound();
  survived.context._runRound();
  assert.equal(survived.state.result, 'stopped');
  assert.equal(survived.state.player.stamina, 18);
});
