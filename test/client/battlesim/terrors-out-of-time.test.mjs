import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../../../public/js/battlesim/books/541/state.js';
import { createCombat } from '../../../public/js/battlesim/books/541/combat.js';
import { definition as english } from '../../../public/js/battlesim/books/541/definition.js';
import { definition as bulgarian } from '../../../public/js/battlesim/books/4289/definition.js';

function fixture(saved, edition = english, run = {}) {
  if (saved) run[edition.stateKey] = structuredClone(saved);
  const context = {
    bookId: edition.id, currentBookId: edition.id, stateKey: edition.stateKey,
    currentPlaythrough: () => run, saveState: () => {}, _renderAll: () => {},
    t: key => key, tk: key => key, escapeHtml: text => text,
    SVG_TROPHY: '', SVG_SKULL: '',
  };
  Object.assign(context, createState(() => context), createCombat(() => context));
  context._roll1d6 = () => 2;
  return { ...context, d: context._data() };
}

test('new fights ignore absent enemy health pools', () => {
  const f = fixture();
  assert.equal(f.d.combatRulesVersion, 2);
  for (const enemy of [
    { sta: 12, staMax: 12, end: 0, endMax: 0 },
    { sta: 0, staMax: 0, end: 10, endMax: 10 },
    { sta: 12, staMax: 12, end: 10, endMax: 10 },
    { sta: 0, staMax: 0, end: 0, endMax: 0 },
  ]) {
    Object.assign(f.d.enemy, enemy);
    assert.equal(f._enemyDefeated(f.d), false);
  }
});

test('either exhausted tracked health pool ends a future fight', () => {
  const f = fixture();
  for (const enemy of [
    { sta: 0, staMax: 12, end: 0, endMax: 0 },
    { sta: 0, staMax: 0, end: 0, endMax: 10 },
    { sta: 0, staMax: 12, end: 10, endMax: 10 },
    { sta: 12, staMax: 12, end: 0, endMax: 10 },
  ]) {
    Object.assign(f.d.enemy, enemy);
    assert.equal(f._enemyDefeated(f.d), true);
  }
});

test('loading a legacy fight does not migrate its rules or saved values', () => {
  const saved = JSON.parse(JSON.stringify(fixture().d));
  delete saved.combatRulesVersion;
  Object.assign(saved.enemy, { name: 'Hunchback', sta: 8, staMax: 15, end: 0, endMax: 0 });
  saved.player.stamina = 9;
  saved.roundsThisBattle = 3;
  const f = fixture(saved);
  assert.deepEqual(JSON.parse(JSON.stringify(f.d)), saved);
  assert.equal(f._enemyDefeated(f.d), true);
  f._resetBattle();
  assert.equal(f.d.combatRulesVersion, 2);
  assert.equal(f._enemyDefeated(f.d), false);
});

test('Stamina-only encounters play rounds instead of granting instant victory', () => {
  const f = fixture();
  f.d.rolled = true;
  Object.assign(f.d.player, { strength: 7, stamina: 14, staminaInitial: 14, endurance: 14, enduranceInitial: 14 });
  Object.assign(f.d.enemy, { name: 'Hunchback', value: 7, sta: 12, staMax: 12, end: 0, endMax: 0 });
  f._runRound();
  assert.equal(f.d.roundsThisBattle, 1);
  assert.equal(f.d.enemy.sta, 10);
  assert.equal(f.d.player.stamina, 12);
  assert.equal(f.d.history.length, 0);
});


test('the two editions keep independent fights and history on the same state shape', () => {
  const run = {};
  const original = fixture(undefined, english, run);
  const localized = fixture(undefined, bulgarian, run);
  assert.notEqual(original.d, localized.d);
  original.d.history.push({ enemy: 'Hunchback', outcome: 'win', ts: 10 });
  localized.d.enemy.name = 'Гърбушкото';
  localized._resetBattle();
  assert.equal(original.d.enemy.name, '');
  assert.equal(original.d.history.length, 1);
  assert.equal(localized.d.history.length, 0);
  assert.equal(run.sim541, original.d);
  assert.equal(run.sim4289, localized.d);
});

test('a group round gives each surviving opponent its own attack', async () => {
  const { beginTerrorsEncounter, resolveTerrorsExchange } = await import('../../../public/js/battlesim/books/541/encounters.js');
  const spec = {
    enemies: Array.from({ length: 3 }, () => ({ stamina: 12, endurance: 10, dexterity: 8 })),
    actions: [{
      id: 'khephera', check: { attribute: 'dexterity', strict: true },
      damage: { pool: 'stamina', fixed: 5 }, damageMultiplier: 2,
    }],
    counter: [{ check: { attribute: 'dexterity', strict: true }, damage: { pool: 'stamina', fixed: 2 } }],
  };
  const fight = beginTerrorsEncounter(spec, {
    strength: 8, dexterity: 8, mentality: 8, stamina: 16, staminaInitial: 16,
    endurance: 16, enduranceInitial: 16,
  });
  assert.equal(resolveTerrorsExchange(fight, 'khephera', 0, 2), null);
  const events = resolveTerrorsExchange(fight, 'khephera', 0, 1, () => 0);
  assert.equal(fight.enemies[0].stamina, 0);
  assert.equal(fight.enemies[0].endurance, 10);
  assert.deepEqual(events.filter(event => event.type === 'reply').map(event => event.index), [1, 2]);
  assert.equal(fight.player.stamina, 8);
});

test('a volley rolls accuracy for each loaded bullet and refuses unavailable attacks', async () => {
  const { beginTerrorsEncounter, resolveTerrorsExchange } = await import('../../../public/js/battlesim/books/541/encounters.js');
  const spec = {
    enemies: [{ stamina: 16, dexterity: 8 }],
    actions: [
      { id: 'pistol', resource: 'bullets', volley: 3, check: { attribute: 'dexterity' }, damage: { pool: 'stamina', dice: 2 } },
      { id: 'pistolButt', onlyWithoutBullets: true, check: { attribute: 'dexterity' }, damage: { pool: 'stamina', fixed: 2 } },
    ],
    counter: [{ check: { attribute: 'dexterity' }, damage: { pool: 'stamina', fixed: 2 } }],
  };
  const fight = beginTerrorsEncounter(spec, {
    strength: 8, dexterity: 8, mentality: 8, stamina: 16, staminaInitial: 16,
    endurance: 16, enduranceInitial: 16,
  }, { bullets: 2 });
  assert.equal(resolveTerrorsExchange(fight, 'pistolButt', 0, 1), null);
  assert.equal(resolveTerrorsExchange(fight, 'pistol', 0, 3), null);
  assert.equal(fight.bullets, 2);
  const rolls = [0.2, 0.2, 0.4, 0.4, 0.95, 0.95, 0.95, 0.95];
  const events = resolveTerrorsExchange(fight, 'pistol', 0, 2, () => rolls.shift());
  assert.deepEqual(events.map(event => event.success), [true, false, false]);
  assert.equal(fight.enemies[0].stamina, 10);
  assert.equal(fight.bullets, 0);
  assert.equal(fight.shotsFired, 2);
  assert.equal(resolveTerrorsExchange(fight, 'pistol', 0, 1), null);
});

test('horde health is shared and a weak sword strike still deals one damage die', async () => {
  const { beginTerrorsEncounter, resolveTerrorsExchange } = await import('../../../public/js/battlesim/books/541/encounters.js');
  const spec = {
    enemies: [{ dexterity: 9 }], sharedHealthDice: 4, win: 83,
    actions: [{
      id: 'greatSword', check: { attribute: 'strength' },
      damage: { pool: 'stamina', dice: 2 }, missDamage: { pool: 'stamina', dice: 1 },
    }],
  };
  const fight = beginTerrorsEncounter(spec, {
    strength: 8, dexterity: 8, mentality: 8, stamina: 16, staminaInitial: 16,
    endurance: 16, enduranceInitial: 16,
  }, {}, () => 0.2);
  assert.deepEqual(fight.initialHealthDice, [2, 2, 2, 2]);
  const roll = resolveTerrorsExchange(fight, 'greatSword', 0, 1, () => 0.9);
  assert.equal(roll[0].success, false);
  assert.deepEqual(roll[0].damageDice, [6]);
  assert.equal(fight.enemies[0].stamina, 2);
});

test('a printed combat transition stops at the returned episode without taking another action', async () => {
  const { beginTerrorsEncounter, resolveTerrorsExchange } = await import('../../../public/js/battlesim/books/541/encounters.js');
  const spec = {
    enemies: [{ strength: 8 }],
    actions: [{
      id: 'breakFree', check: { attribute: 'strength', opposed: 'strength' },
      hit: { destination: 298 }, miss: { outcome: 'loss', destination: 271 },
    }],
  };
  const fight = beginTerrorsEncounter(spec, {
    strength: 8, dexterity: 8, mentality: 8, stamina: 16, staminaInitial: 16,
    endurance: 16, enduranceInitial: 16,
  });
  assert.equal(resolveTerrorsExchange(fight, 'breakFree', 0, 1, () => 0.2)[0].success, true);
  assert.equal(fight.status, 'continue');
  assert.equal(fight.destination, 298);
  assert.equal(resolveTerrorsExchange(fight, 'breakFree', 0), null);
});
