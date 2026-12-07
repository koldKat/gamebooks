import test from 'node:test';
import assert from 'node:assert/strict';
import * as definition from '../../../public/js/battlesim/books/214/definition.js';
import {createCombat} from '../../../public/js/battlesim/engines/rebel-planet/combat.js';
import {createState} from '../../../public/js/battlesim/engines/rebel-planet/state.js';
import {selectTarget, startEncounter} from '../../../public/js/battlesim/engines/rebel-planet/encounter.js';
import {loadFixtureRoster} from './roster-fixtures.mjs';

await loadFixtureRoster(214);
function fixture(face = 1) {
  const run = {}, ctx = {...definition, currentPlaythrough: () => run, saveState() {}, _renderAll() {}, t: key => key, escapeHtml: String};
  Object.assign(ctx, createState(() => ctx), createCombat(() => ctx));
  ctx._roll2d6 = () => 2; ctx._roll1d6 = () => face;
  const d = ctx._data();
  Object.assign(d, {rolled: true, roundsThisBattle: 5, enemyHitStreak: 2, extension: {kept: true}});
  Object.assign(d.player, {skill: 10, skillInitial: 12, stamina: 24, staminaInitial: 24, luck: 7, luckInitial: 12, enemyWoundDamage: 5, forceLossAfterRounds: 6, hasTailAttack: true, escalatingDamage: true});
  Object.assign(d.enemy, {name: 'Saved rival', skill: 20, stamina: 8, staminaMax: 10});
  return {ctx, d, run};
}

test('all six tail rolls remain independent of a primary win, loss or tie', () => {
  for (let face = 1; face <= 6; face++) for (const skill of [0, 10, 20]) {
    const {ctx, d} = fixture(face); d.enemy.skill = skill; ctx._runRound();
    assert.equal(d.player.stamina, 24 - (skill === 20 ? 4 : 0) - (face >= 5 ? 2 : 0));
    assert.equal(d.enemyHitStreak, skill === 20 ? 3 : 2);
    assert.deepEqual(d.pendingLuckQueue, skill === 20 ? [{kind: 'enemy-hit'}] : skill === 0 ? [{kind: 'player-hit'}] : []);
    assert.equal(d.roundsThisBattle, 6);
  }
});

test('saved Luck does not replay tail damage or increment the escalating hit counter', () => {
  const {ctx, d, run} = fixture(); d.player.stamina = 17; d.enemyHitStreak = 3;
  d.pendingLuckQueue = [{kind: 'enemy-hit', extension: true}]; run.sim214 = JSON.parse(JSON.stringify(d));
  ctx._testLuck(); assert.equal(run.sim214.player.stamina, 18); assert.equal(run.sim214.enemyHitStreak, 3);
  assert.equal(run.sim214.roundsThisBattle, 5); ctx._runRound();
  assert.equal(run.sim214.player.stamina, 13); assert.equal(run.sim214.enemyHitStreak, 4);
  assert.deepEqual(run.sim214.extension, {kept: true});
});

test('a localized edition uses its own state and leaves the original saved fight intact', () => {
  const {run, d} = fixture();
  const savedFight = structuredClone(d);
  const translation = { ...definition.definition, stateKey: 'sim-test-translation', language: 'bg' };
  const translatedState = createState(() => ({definition: translation, currentPlaythrough: () => run}));
  const translatedFight = translatedState._data();
  translatedFight.player.stamina = 10;

  assert.equal(translatedFight.rolled, false);
  assert.equal(run[translation.stateKey].player.stamina, 10);
  assert.deepEqual(run.sim214, savedFight);
});

test('catalog settings drive escalating damage and tail threshold/damage', () => {
  const saved = {...definition.REBEL_RULES};
  try {
    Object.assign(definition.REBEL_RULES, {escalatingBaseDamage: 4, escalatingPerHit: 2, tailHitMin: 4, tailDamage: 3});
    const {ctx, d} = fixture(4); ctx._runRound();
    assert.equal(d.player.stamina, 13); assert.equal(d.enemyHitStreak, 3);
  } finally { Object.assign(definition.REBEL_RULES, saved); }
});

test('fatal primary wounds skip the independent tail roll and clear pending Luck', () => {
  const {ctx, d} = fixture(); d.player.stamina = 3;
  ctx._roll1d6 = () => {throw Error('Dead player received an extra tail roll');}; ctx._runRound();
  assert.equal(d.player.stamina, 0); assert.equal(d.enemyHitStreak, 3);
  assert.deepEqual(d.pendingLuckQueue, []); assert.equal(d.history.length, 1);
});

test('tail still resolves on a victorious primary exchange without adding its own Luck event', () => {
  const {ctx, d} = fixture(5); d.enemy.skill = 0; d.enemy.stamina = 2; ctx._runRound();
  assert.equal(d.player.stamina, 22); assert.equal(d.enemy.stamina, 0);
  assert.equal(d.history.length, 1); assert.equal(d.history[0].playerStamina, 22);
  assert.deepEqual(d.pendingLuckQueue, []);
});

test('disabled encounter toggles preserve custom wounds and the existing hit counter', () => {
  const {ctx, d} = fixture(); d.player.hasTailAttack = d.player.escalatingDamage = false;
  ctx._roll1d6 = () => {throw Error('Disabled tail rolled');}; ctx._runRound();
  assert.equal(d.player.stamina, 19); assert.equal(d.enemyHitStreak, 2);
  assert.equal(d.player.enemyWoundDamage, 5); ctx._skipLuck();
  assert.ok(d.log.includes('battlesim214.log.round_limit')); assert.equal(d.history.length, 0);
});

function encounterFixture(rules, doubles, dice = [], opponents = [
  {name: 'First', skill: 7, stamina: 4}, {name: 'Second', skill: 6, stamina: 4},
]) {
  const {ctx, d, run} = fixture();
  startEncounter(d, {section: 24, name: 'Patrol', rules, opponents});
  ctx._roll2d6 = () => { assert.ok(doubles.length, 'unexpected roll of two dice'); return doubles.shift(); };
  ctx._roll1d6 = () => { assert.ok(dice.length, 'unexpected roll of one die'); return dice.shift(); };
  return {ctx, d, run, finishRound: () => { while (d.pendingLuckQueue.length) ctx._skipLuck(); }};
}

test('a simultaneous fight allows one target, a free attack, and named Luck after reload', () => {
  const {ctx, d, run} = encounterFixture({order: 'simultaneous', rerollDefense: true}, [4, 2, 2, 12, 2]);
  ctx._runRound();
  assert.deepEqual(d.encounter.opponents.map(enemy => enemy.stamina), [2, 4]);
  assert.equal(d.player.stamina, 22);
  assert.deepEqual(d.pendingLuckQueue, [{kind: 'player-hit', index: 0}, {kind: 'enemy-hit', index: 1}]);
  run.sim214 = structuredClone(d);
  ctx._skipLuck();
  ctx._testLuck();
  assert.equal(run.sim214.player.stamina, 23);
  assert.equal(run.sim214.encounter.target, 0);
  selectTarget(run.sim214.encounter, 1);
  assert.equal(run.sim214.encounter.target, 1);
});

test('a sequential fight advances only after Luck and records one result for the whole patrol', () => {
  const {ctx, d, finishRound} = encounterFixture({order: 'sequential'}, [12, 2, 12, 2], [], [
    {name: 'First', skill: 7, stamina: 2}, {name: 'Second', skill: 6, stamina: 2},
  ]);
  selectTarget(d.encounter, 1);
  ctx._runRound();
  assert.equal(d.encounter.target, 0);
  finishRound();
  assert.equal(d.encounter.target, 1);
  assert.equal(d.history.length, 0);
  ctx._runRound();
  finishRound();
  assert.equal(d.encounter.result, 'win');
  ctx._runRound();
  assert.deepEqual(d.history.map(item => [item.enemy, item.outcome]), [['Patrol', 'win']]);
});

test('the nonlethal floor halts further attacks and leaves the book to decide the outcome', () => {
  const {ctx, d} = encounterFixture({order: 'simultaneous', staminaFloor: 4}, [2, 12]);
  d.player.stamina = 5;
  ctx._runRound();
  assert.equal(d.player.stamina, 4);
  assert.equal(d.encounter.result, 'stopped');
  assert.deepEqual(d.history, []);
});

test('the Throttlebush uses one threshold roll rather than opposed attack strengths', () => {
  const {ctx, d, finishRound} = encounterFixture({order: 'single', threshold: 7}, [6, 7], [], [
    {name: 'Throttlebush', skill: 0, stamina: 14},
  ]);
  ctx._runRound();
  finishRound();
  assert.equal(d.player.stamina, 22);
  ctx._runRound();
  finishRound();
  assert.equal(d.encounter.opponents[0].stamina, 12);
});

test('an independent tail strike stops after its owner falls and can occur every other round', () => {
  const {ctx, d, finishRound} = encounterFixture(
    {order: 'simultaneous', tail: {opponent: 0, every: 2}}, [12, 2, 2, 12, 2, 2, 12, 2], [6],
  );
  ctx._runRound();
  finishRound();
  assert.equal(d.player.stamina, 24);
  ctx._runRound();
  finishRound();
  assert.equal(d.player.stamina, 22);
  assert.equal(d.encounter.target, 1);
  d.roundsThisBattle = 3;
  ctx._runRound();
  finishRound();
  assert.equal(d.player.stamina, 22);
});

test('a successful robot attack allows a persistent choice before applying damage', () => {
  const {ctx, d, run} = encounterFixture({order: 'single', antenna: true, escalation: true}, [12, 2]);
  d.encounter.advantage = true;
  ctx._runRound();
  assert.equal(d.encounter.pendingAntenna, 0);
  assert.equal(d.encounter.opponents[0].stamina, 4);
  run.sim214 = structuredClone(d);
  ctx._runRound(true);
  assert.equal(run.sim214.encounter.pendingAntenna, null);
  assert.equal(run.sim214.encounter.opponents[0].skill, 6);
  assert.equal(run.sim214.encounter.opponents[0].stamina, 4);
  assert.equal(run.sim214.roundsThisBattle, 1);
});
