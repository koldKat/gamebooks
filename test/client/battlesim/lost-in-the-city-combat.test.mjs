import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveRound, summarizeCombat, tossCoins } from '../../../public/js/battlesim/engines/lost-in-the-city/combat.js';
import { acceptRound, allyAvailable, canExtend, customRule, fightResult, initialState, rememberResult, rollRound,
  startFight } from '../../../public/js/battlesim/engines/lost-in-the-city/state.js';

const standard = { roundCount: 3, coinsPerRound: 3, required: 2 };
const heads = ['heads', 'heads', 'tails'];
const tails = ['heads', 'tails', 'tails'];

test('ordinary fights count wins and the Blue Fang leader favors tails', () => {
  const normal = [heads, heads, tails].map(flips => resolveRound(standard, flips));
  assert.equal(summarizeCombat(standard, normal.slice(0, 2)).outcome, null);
  assert.equal(summarizeCombat(standard, normal).outcome, 'win');

  const reversed = { ...standard, winningSide: 'tails' };
  const rounds = [heads, tails, tails].map(flips => resolveRound(reversed, flips));
  assert.deepEqual(rounds.map(round => round.won), [false, true, true]);
  assert.equal(summarizeCombat(reversed, rounds).outcome, 'win');
});

test('Red Lotus totals flips and cannot take more quarters than the player has', () => {
  const rule = { ...standard, scoring: 'coins', required: 5, quartersPerTail: true, quartersOnWin: 4 };
  const rounds = [
    ['heads', 'heads', 'heads'], tails, tails,
  ].map(flips => resolveRound(rule, flips));
  const result = summarizeCombat(rule, rounds, 2);
  assert.equal(result.wins, 1);
  assert.equal(result.favorableFlips, 5);
  assert.equal(result.outcome, 'win');
  assert.equal(result.quartersLost, 2);
  assert.equal(result.quarters, 4);
});

test('an all-rounds preset ends on its first loss', () => {
  const rule = { ...standard, required: 3, stopOnLoss: true };
  assert.equal(summarizeCombat(rule, [resolveRound(rule, heads)]).finished, false);
  assert.equal(summarizeCombat(rule, [resolveRound(rule, tails)]).outcome, 'loss');
});

test('the dictator requires item checks and an ally can turn a losing round into a win', () => {
  const rule = { ...standard, roundCount: 10, required: 7, itemCheck: true };
  assert.throws(() => resolveRound(rule, heads), RangeError);
  const helped = resolveRound(rule, tails, { forcedWin: true, itemCheck: ['heads', 'tails'] });
  assert.equal(helped.won, true);
  assert.equal(helped.itemLost, 'first');
  assert.equal(resolveRound(rule, heads, { itemCheck: ['tails', 'tails'] }).itemLost, 'last');
  assert.equal(resolveRound(rule, heads, { itemCheck: ['heads', 'heads'] }).itemLost, null);
});

test('coin tossing accepts a controllable random source', () => {
  const samples = [0, 0.499, 0.5, 0.999];
  assert.deepEqual(tossCoins(samples.length, () => samples.shift()), ['heads', 'heads', 'tails', 'tails']);
});

test('a pending round persists independently and the ally can intervene once', () => {
  const state = initialState();
  startFight(state, { ...standard, itemCheck: true, allyOnce: true }, { name: 'Dictator', allowWeapon: true });
  const fight = state.fight;
  assert.equal(rollRound(fight, () => 1), true);
  assert.equal(rollRound(fight, () => 0), false);
  assert.equal(acceptRound(fight, true), true);
  assert.equal(fight.rounds[0].won, true);
  assert.equal(allyAvailable(fight), false);
  rollRound(fight, () => 1);
  acceptRound(fight, true);
  assert.equal(fight.rounds[1].won, false);
  assert.equal(fightResult(fight).outcome, null);
});

test('extra rounds and duplicate result submissions preserve one history entry', () => {
  const state = initialState();
  startFight(state, { ...customRule, quartersOnWin: 3 }, { name: 'Custom', allowWeapon: true });
  for (const random of [() => 0, () => 1, () => 1]) {
    rollRound(state.fight, random);
    acceptRound(state.fight);
  }
  assert.equal(canExtend(state.fight), true);
  state.fight.extraRounds = true;
  for (let i = 0; i < 2; i++) {
    rollRound(state.fight, () => 0);
    acceptRound(state.fight);
  }
  assert.equal(fightResult(state.fight).outcome, 'win');
  assert.equal(rememberResult(state, 1), true);
  assert.equal(rememberResult(state, 2), false);
  assert.equal(state.history.length, 1);
  assert.equal(state.quarters, 3);
});
