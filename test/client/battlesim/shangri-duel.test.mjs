import test from 'node:test';
import assert from 'node:assert/strict';
import { startDuel, duelAction } from '../../../public/js/battlesim/engines/shangri-duel/core.js';

const player = {name: 'Dimar', attack: 5, defence: 6, hp: 4, shuriken: 0, daggers: 0};
const emperor = {name: 'Black Emperor', attack: 7, defence: 6, hp: 8};
const roll = (...dice) => () => (dice.shift() - 0.5) / 6;
const act = (fight, kind, ...dice) => duelAction(fight, {kind, expectedRevision: fight.revision}, roll(...dice));

test('the Emperor attacks first, ties are defended, and attacks alternate', () => {
  let fight = startDuel(player, emperor);
  assert.equal(fight.phase, 'enemy');
  fight = act(fight, 'attack', 1, 2);
  assert.equal(fight.player.hp, 4);
  assert.equal(fight.phase, 'player');
  fight = act(fight, 'attack', 6, 1);
  assert.equal(fight.opponent.hp, 7);
  assert.equal(fight.phase, 'enemy');
  fight = act(fight, 'attack', 6, 1);
  assert.equal(fight.player.hp, 3);
});

test('each shuriken hits on 3–6; all daggers hit and are expended', () => {
  let fight = startDuel({...player, shuriken: 4, daggers: 3}, emperor);
  fight = act(fight, 'shuriken', 1, 2, 3, 6);
  assert.equal(fight.opponent.hp, 6);
  assert.equal(fight.player.shuriken, 0);
  assert.equal(fight.phase, 'opening');
  fight = act(fight, 'daggers');
  assert.equal(fight.opponent.hp, 3);
  assert.equal(fight.player.daggers, 0);
  assert.equal(fight.phase, 'enemy');
});

test('a fatal strike ends combat immediately with the corresponding outcome', () => {
  let fight = startDuel({...player, hp: 1}, emperor);
  fight = act(fight, 'attack', 6, 1);
  assert.equal(fight.status, 'loss');
  assert.equal(fight.phase, 'complete');
  assert.throws(() => act(fight, 'attack', 6, 1));
  fight = startDuel(player, {...emperor, hp: 1});
  fight = act(fight, 'attack', 1, 2);
  fight = act(fight, 'attack', 6, 1);
  assert.equal(fight.status, 'win');
  assert.equal(fight.opponent.hp, 0);
});

test('drawing a sword with unused missiles records the book warning and preserves them', () => {
  const fight = startDuel({...player, shuriken: 2}, emperor);
  const next = act(fight, 'sword');
  assert.equal(next.events[0].unused, true);
  assert.equal(next.player.shuriken, 2);
  assert.equal(next.phase, 'enemy');
  assert.throws(() => duelAction(next, {kind: 'attack', expectedRevision: 0}));
  assert.equal(fight.phase, 'opening');
});
