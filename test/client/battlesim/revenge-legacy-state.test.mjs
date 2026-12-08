import test from 'node:test';
import assert from 'node:assert/strict';
import { createFantasyState } from '../../../public/js/battlesim/engines/fighting-fantasy/state.js';
import { resolveWound } from '../../../public/js/battlesim/engines/fighting-fantasy/core.js';
import { normalizeSavedState } from '../../../public/js/battlesim/books/254/state.js';

const legacy = pendingLuck => ({
  player:{skill:9,skillInitial:9,stamina:12,staminaInitial:20,luck:7,luckInitial:9,provisionsLeft:8},
  enemy:{name:'Ghoul',skill:8,stamina:5,staminaMax:7},
  rolled:true,roundsThisBattle:3,pendingLuck,
  history:[{enemy:'Wolf',outcome:'win',playerStamina:17,playerStaminaMax:20,ts:123}],
  log:['<svg><path></path></svg>Previous fight &amp; prize.'],
});

test('opening a migrated fight cannot change the run, history, or pending wound', () => {
  const original = legacy('enemy-hit'), expected = structuredClone(original);
  const run = {sim254:original};
  let writes = 0;
  const state = createFantasyState({id:254,stateKey:'sim254'}, () => ({
    getBookId:() => 254,getRun:() => run,saveState:() => {writes++;},
  }), normalizeSavedState);
  const preview = state.read();
  assert.equal(state.read(), preview, 'confirmation sees the same read-only projection');
  assert.deepEqual(run.sim254, expected);
  assert.equal(writes, 0);
  assert.equal(preview.fight.round, 3);
  assert.equal(preview.fight.pending.direction, 'incoming');
  assert.equal(preview.log[0], 'Previous fight & prize.');
  state.change(data => {data.fight = resolveWound(data.fight);});
  assert.equal(run.sim254.character.stamina, 12);
  assert.deepEqual(run.sim254.history, expected.history);
  assert.equal(writes, 1);
});

test('a pending outgoing Luck roll preserves the former hit and its Luck adjustment', () => {
  const original = legacy('player-hit');
  const fight = normalizeSavedState(original).fight;
  assert.equal(fight.enemies[0].stamina, 7);
  assert.equal(resolveWound(fight).enemies[0].stamina, 5);
  assert.equal(resolveWound(fight, true, () => 1).enemies[0].stamina, 3);
  assert.equal(resolveWound(fight, true, () => 6).enemies[0].stamina, 6);
});

test('a completed legacy fight retains its recorded outcome without awarding it again', () => {
  const original = legacy(null);
  original.enemy.stamina = 0;
  original.history.push({enemy:'Ghoul',outcome:'win',ts:124});
  const projected = normalizeSavedState(original);
  assert.equal(projected.fight.status, 'win');
  assert.equal(projected.fight.recorded, true);
  assert.deepEqual(projected.history, original.history);
});
