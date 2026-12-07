import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCombat } from '../../../public/js/battlesim/books/228/combat.js';
import { SIDE_WOUND_DMG, MAX_EXTRA_ATTACKERS } from '../../../public/js/battlesim/books/228/definition.js';
import { createState } from '../../../public/js/battlesim/books/228/state.js';

function fixture(saved) {
  const pt = saved ? { sim228: structuredClone(saved) } : {};
  const dice = [];
  const context = {
    stateKey: 'sim228', MAX_EXTRA_ATTACKERS, SIDE_WOUND_DMG,
    currentPlaythrough: () => pt, saveState: () => {}, escapeHtml: v => v,
    _renderAll: () => {},
    t: (key, params) => JSON.stringify({ key, params }),
  };
  Object.assign(context, createState(() => context), createCombat(() => context));
  context._roll2d6 = () => {
    assert.ok(dice.length >= 2, 'unexpected dice roll');
    return dice.shift() + dice.shift();
  };
  const d = context._data();
  Object.assign(d.player, { skill: 6, skillInitial: 6, stamina: 20, staminaInitial: 20, luck: 6 });
  Object.assign(d.enemy, { name: 'Main', skill: 6, stamina: 12, staminaMax: 12 });
  Object.assign(d.sideEnemies[0], { name: 'Side', skill: 6, staminaMax: 8 });
  d.rolled = true;
  return { d, runRound: context._runRound, resetEncounter: () => context._resetEncounterKnobs(d), roll: (...values) => {
    dice.push(...values); context._runRound(); assert.equal(dice.length, 0);
  } };
}

test('simultaneous opponents retain independent player rolls', () => {
  const f = fixture(); f.d.extraAttackers = 1;
  f.roll(1, 2, 1, 1, 6, 6, 1, 1);
  assert.equal(f.d.enemy.stamina, 10);
  assert.equal(f.d.player.stamina, 20);
  assert.equal(f.d.sideEnemies[0].staminaMax, 8);
});

test('fatal side damage overrides victory and clears pending luck', () => {
  const f = fixture(); f.d.extraAttackers = 1;
  f.d.player.stamina = 2; f.d.enemy.stamina = 2;
  f.roll(1, 2, 1, 1, 1, 1, 6, 6);
  assert.equal(f.d.enemy.stamina, 0);
  assert.equal(f.d.player.stamina, 0);
  assert.equal(f.d.history.length, 1);
  assert.equal(f.d.history[0].outcome, 'loss');
  assert.equal(f.d.pendingLuckQueue.length, 0);
  f.runRound(); assert.equal(f.d.history.length, 1);
});

test('loading legacy fights does not enable new outcome rules', () => {
  const saved = fixture().d; delete saved.combatRulesVersion;
  const f = fixture(saved); f.d.extraAttackers = 1;
  f.d.player.stamina = 2; f.d.enemy.stamina = 2;
  f.roll(1, 2, 1, 1, 1, 1, 6, 6);
  assert.equal(f.d.history[0].outcome, 'win');
  f.resetEncounter();
  assert.equal(f.d.combatRulesVersion, 2);
  assert.equal(f.d.player.stamina, 0);
  assert.equal(f.d.player.skill, 6);
});

test('ties, wound settings and first strikes remain unchanged', () => {
  const f = fixture(); f.d.player.enemyWoundDamage = 3;
  f.roll(1, 2, 1, 2);
  assert.equal(f.d.player.stamina, 20);
  assert.equal(f.d.enemy.stamina, 12);
  f.roll(1, 1, 6, 6);
  assert.equal(f.d.player.stamina, 17);
  const first = fixture(); first.d.player.enemyAutoWinFirstRound = true;
  first.roll();
  assert.equal(first.d.player.stamina, 18);
});
