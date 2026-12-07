import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCombat } from '../../../public/js/battlesim/books/230/combat.js';
import { SIDE_WOUND_DMG } from '../../../public/js/battlesim/books/230/definition.js';
import { createState } from '../../../public/js/battlesim/books/230/state.js';
import english from '../../../public/js/i18n/en/battlesim/battlesim230.js';
import bulgarian from '../../../public/js/i18n/bg/battlesim/battlesim4208.js';

function fixture(saved) {
  const pt = saved ? { sim230: structuredClone(saved) } : {};
  const dice = [];
  const engine = {
    stateKey: 'sim230', SIDE_WOUND_DMG,
    currentPlaythrough: () => pt, saveState: () => {}, escapeHtml: v => v,
    _renderAll: () => {},
    t: (key, params) => JSON.stringify({ key, params }),
  };
  Object.assign(engine, createState(() => engine), createCombat(() => engine));
  engine._roll2d6 = () => {
    assert.ok(dice.length >= 2, 'unexpected dice roll');
    return dice.shift() + dice.shift();
  };
  const d = engine._data();
  return { d, engine, roll: (...values) => {
    dice.push(...values); engine._runRound(); assert.equal(dice.length, 0);
  }, luck: (...values) => {
    dice.push(...values); engine._testLuck(); assert.equal(dice.length, 0);
  } };
}

function ready(f) {
  Object.assign(f.d.player, { skill: 6, skillInitial: 6, stamina: 20, staminaInitial: 20, luck: 6 });
  Object.assign(f.d.enemy, { name: 'Main', skill: 6, stamina: 12, staminaMax: 12 });
  Object.assign(f.d.sideEnemy, { name: 'Side', skill: 6, stamina: 8, staminaMax: 8 });
  f.d.rolled = true;
  f.d.pairedFight = true;
  return f;
}

test('only the highest attacker wounds, using one shared player roll', () => {
  const f = ready(fixture());
  f.roll(2, 2, 1, 1, 6, 6);
  assert.equal(f.d.enemy.stamina, 12);
  assert.equal(f.d.player.stamina, 18);
  assert.equal(f.d.pendingLuckQueue.length, 1);
  assert.equal(f.d.pendingLuckQueue[0].kind, 'side-hit');
});

test('highest main opponent lands just one configured wound', () => {
  const f = ready(fixture()); f.d.player.enemyWoundDamage = 3;
  f.roll(1, 1, 6, 6, 3, 3);
  assert.equal(f.d.player.stamina, 17);
  assert.equal(f.d.pendingLuckQueue.length, 1);
});

test('a tie for highest causes no damage or luck event', () => {
  for (const rolls of [[6, 6, 6, 6, 1, 1], [1, 1, 6, 6, 6, 6], [6, 6, 1, 1, 6, 6]]) {
    const f = ready(fixture()); f.roll(...rolls);
    assert.equal(f.d.player.stamina, 20);
    assert.equal(f.d.enemy.stamina, 12);
    assert.equal(f.d.pendingLuckQueue.length, 0);
  }
});

test('defeating one opponent promotes the survivor without awarding a win', () => {
  const f = ready(fixture()); f.d.enemy.stamina = 2;
  f.roll(6, 6, 1, 1, 2, 2);
  assert.equal(f.d.enemy.name, 'Side');
  assert.equal(f.d.enemy.stamina, 8);
  assert.equal(f.d.sideEnemy.stamina, 0);
  assert.equal(f.d.history.length, 0);
  f.d.enemy.stamina = 2;
  f.roll(6, 6, 1, 1);
  assert.equal(f.d.history.length, 1);
  assert.equal(f.d.history[0].outcome, 'win');
  f.engine._runRound(); assert.equal(f.d.history.length, 1);
});

test('luck finishing a target preserves the other opponent and remaining HP', () => {
  const f = ready(fixture()); f.d.enemy.stamina = 4;
  f.roll(6, 6, 1, 1, 2, 2);
  f.engine._switchTarget(); assert.equal(f.d.enemy.name, 'Main');
  f.luck(1, 1);
  assert.equal(f.d.enemy.name, 'Side');
  assert.equal(f.d.enemy.stamina, 8);
  assert.equal(f.d.history.length, 0);
  assert.equal(f.d.player.luck, 5);
});

test('switching targets preserves injuries and reset restores both opponents', () => {
  const f = ready(fixture()); f.d.sideEnemy.stamina = 5;
  f.engine._switchTarget();
  assert.equal(f.d.enemy.name, 'Side'); assert.equal(f.d.enemy.stamina, 5);
  f.roll(6, 6, 1, 1, 2, 2);
  assert.equal(f.d.enemy.stamina, 3);
  assert.equal(f.d.sideEnemy.stamina, 12);
  f.engine._skipLuck(); f.engine._resetBattle();
  assert.equal(f.d.enemy.stamina, 8); assert.equal(f.d.sideEnemy.stamina, 12);
});

test('fatal damage records one loss and cannot be rolled again', () => {
  const f = ready(fixture()); f.d.player.stamina = 2;
  f.roll(1, 1, 2, 2, 6, 6);
  assert.equal(f.d.player.stamina, 0); assert.equal(f.d.history[0].outcome, 'loss');
  assert.equal(f.d.pendingLuckQueue.length, 0);
  f.engine._runRound(); assert.equal(f.d.history.length, 1);
});

test('loading an existing fight preserves all saved fields and legacy independent rolls', () => {
  const saved = ready(fixture()).d; delete saved.combatRulesVersion; delete saved.sideEnemy.stamina;
  const f = fixture(saved);
  assert.deepEqual(JSON.parse(JSON.stringify(f.d)), JSON.parse(JSON.stringify(saved)));
  f.roll(2, 2, 1, 1, 1, 1, 6, 6);
  assert.equal(f.d.enemy.stamina, 10); assert.equal(f.d.player.stamina, 18);
  assert.equal(f.d.pendingLuckQueue.length, 2);
  f.engine._resetEncounterKnobs(f.d);
  assert.equal(f.d.combatRulesVersion, 2);
  assert.equal(f.d.player.skill, 6); assert.equal(f.d.player.stamina, 18);
});

test('single-opponent and first-strike overrides do not roll extra dice', () => {
  const f = ready(fixture()); f.d.pairedFight = false;
  f.roll(6, 6, 1, 1); assert.equal(f.d.enemy.stamina, 10);
  f.engine._skipLuck(); f.engine._resetBattle(); f.d.player.enemyAutoWinFirstRound = true;
  f.roll(); assert.equal(f.d.player.stamina, 18);
});

test('every simulator translation is defined, including the new target controls', () => {
  const source = ['panel', 'combat', 'effects'].map(name =>
    readFileSync(new URL(`../../../public/js/battlesim/books/230/${name}.js`, import.meta.url), 'utf8'),
  ).join('\n');
  for (const [key] of source.matchAll(/['"](battlesim230\.[\w.]+)['"]/g)) {
    assert.equal(typeof english[key.slice(1, -1)], 'string', key);
  }
  for (const [key, value] of Object.entries(english)) {
    const localized = bulgarian[key.replace('battlesim230.', 'battlesim4208.')];
    assert.equal(typeof localized, 'string', key);
    const placeholders = text => [...new Set(text.match(/\{\w+\}/g) || [])].sort();
    assert.deepEqual(placeholders(localized), placeholders(value), key);
  }
  assert.equal(english['battlesim230.btn.switch_target'], 'Switch attack target');
});
