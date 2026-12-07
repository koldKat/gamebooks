import assert from 'node:assert/strict';
import test from 'node:test';
import { createCombat } from '../../../public/js/battlesim/books/226/combat.js';
import { createState } from '../../../public/js/battlesim/books/226/state.js';
import english from '../../../public/js/i18n/en/battlesim/battlesim226.js';
import bulgarian from '../../../public/js/i18n/bg/battlesim/battlesim4205.js';

function encounter(key, rolls) {
  const run = {};
  const context = {
    stateKey: key,
    currentPlaythrough: () => run,
    MAX_PROVISIONS: 5,
    MAX_TABASHA_USES: 9,
    escapeHtml: text => text,
    saveState() {},
    _renderAll() {},
    t: name => name,
  };
  Object.assign(context, createState(() => context), createCombat(() => context));
  context._roll2d6 = () => rolls.shift();
  const data = context._data();
  data.rolled = true;
  Object.assign(data.player, { skill: 12, stamina: 15, attackModifier: 10 });
  Object.assign(data.enemy, { skill: 1, stamina: 1, staminaMax: 1 });
  Object.assign(data, { oneStrike: true, oneStrikeCount: 2 });
  return { context, data, run };
}

test('one-strike ties retry and grouped opponents must each be defeated', () => {
  const { context, data, run } = encounter('sim4205', [6, 6, 10, 4, 8, 3]);
  context._runRound();
  assert.equal(data.oneStrikeWins, 0);
  context._runRound();
  assert.equal(data.oneStrikeWins, 1);
  assert.equal(data.enemy.stamina, 1);
  assert.equal(data.history.length, 0);
  context._runRound();
  assert.equal(data.enemy.stamina, 0);
  assert.equal(data.history[0].outcome, 'win');
  assert.equal(data.pendingLuckQueue.length, 0);
  assert.equal(run.sim4205, data);
  assert.equal(run.sim226, undefined);
});

test('one-strike ignores Skill and losing a duel ends the fight', () => {
  const { context, data, run } = encounter('sim226', [4, 11]);
  context._runRound();
  assert.equal(data.player.stamina, 0);
  assert.equal(data.history[0].outcome, 'loss');
  assert.equal(data.pendingLuckQueue.length, 0);
  assert.equal(run.sim226, data);
  assert.equal(run.sim4205, undefined);
});

test('both editions provide all shared simulator translations', () => {
  const keys = entries => Object.keys(entries).map(key => key.split('.').slice(1).join('.')).sort();
  assert.deepEqual(keys(bulgarian), keys(english));
});
