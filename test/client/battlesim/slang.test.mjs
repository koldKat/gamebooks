import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveCombatCheck, validateCombatCheck} from '../../../public/js/battlesim/engines/slang/combat.js';
import {createQuestState} from '../../../public/js/battlesim/engines/super-endless-quest/state.js';

const player = {combat: 2, firearms: 3, actionPoints: 3, difficultyLevel: 0};
const encounter = {name: 'Guard', skill: 'combat', modifiers: ['strong', 'bold'], difficultyMin: -2,
  difficultyMax: -2, section: 1, win: 2, loss: 3};

test('all 36 dice results use subtraction and zero succeeds', () => {
  for (let first = 1; first <= 6; first++) for (let second = 1; second <= 6; second++) {
    const fight = resolveCombatCheck(player, encounter, {dice: [first, second]});
    assert.equal(fight.total, first - second);
    assert.equal(fight.status, first >= second ? 'win' : 'loss');
    assert.equal(fight.destination, first >= second ? 2 : 3);
    assert.equal(validateCombatCheck(fight), fight);
  }
});

test('applicable adjectives, random difficulty, skill and action point modify the same check', () => {
  const opponent = {...encounter, skill: 'firearms', difficultyMin: -4, difficultyMax: -3};
  const calls = [];
  const result = resolveCombatCheck({...player, difficultyLevel: -1}, opponent, {
    adjectives: ['strong', 'bold', 'tenacious'], useAction: true, dice: [1, 6],
  }, (min, max) => {calls.push([min, max]); return max;});
  assert.deepEqual(calls, [[-4, -3]]);
  assert.equal(result.total, -5 + 3 - 3 + 4 + 2 - 1);
  assert.equal(result.player.actionPoints, 2);
  assert.equal(player.actionPoints, 3);
  assert.deepEqual(result.matched, ['strong', 'bold']);
  assert.throws(() => resolveCombatCheck({...player, actionPoints: 0}, encounter, {useAction: true}));
  assert.throws(() => validateCombatCheck({...result, total: result.total + 1}));
});

test('custom combat has no printed destination and repeated saves record one outcome', () => {
  const {section, win, loss, ...custom} = encounter;
  const run = {}, definition = {id: 1, stateKey: 'sim1'};
  let saved = 0;
  const store = createQuestState(() => ({run, bookId: 1, definition, saveState: () => saved++}), {validateFight: validateCombatCheck});
  assert.equal(store.update(state => {state.fight = resolveCombatCheck(player, custom, {dice: [3, 3]}); return state;}), true);
  assert.equal(run.sim1.fight.destination, null);
  assert.equal(run.sim1.history.length, 1);
  assert.equal(store.update(state => state), true);
  assert.equal(run.sim1.history.length, 1);
  assert.equal(saved, 2);
});

test("Bangkok applies equipment and athletics modifiers and preserves authored result exceptions", () => {
  const extended = {...player, athletics: 2, stealth: 1};
  const tied = {...encounter, section: 5, skill: "firearms", modifiers: [], difficultyMin: -3, difficultyMax: -3, successThreshold: 1, win: 134, loss: 367};
  const failure = resolveCombatCheck(extended, tied, {dice: [3, 3]});
  assert.equal(failure.total, 0); assert.equal(failure.destination, 367); validateCombatCheck(failure);
  const reversed = {...tied, section: 179, modifiers: ["submachineGun"], successThreshold: 0, reverseOutcome: true, win: 54, loss: 280};
  const success = resolveCombatCheck(extended, reversed, {dice: [1, 4], adjectives: ["submachineGun"]});
  assert.equal(success.total, -1); assert.equal(success.destination, 54); assert.equal(success.status, "win"); validateCombatCheck(success);
  const evade = {...encounter, skill: "athletics", modifiers: ["agile"], difficultyMin: -3, difficultyMax: -3};
  const result = resolveCombatCheck(extended, evade, {dice: [1, 2], adjectives: ["agile"]});
  assert.equal(result.total, 0); assert.equal(result.status, "win"); validateCombatCheck(result);
});
