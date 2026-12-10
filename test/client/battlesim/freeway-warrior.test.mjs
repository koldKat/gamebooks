import assert from 'node:assert/strict';
import test from 'node:test';
import { createCombat } from '../../../public/js/battlesim/books/276/combat.js';
import { MEDI_KIT_HEAL } from '../../../public/js/battlesim/books/276/definition.js';
import { createEffects } from '../../../public/js/battlesim/books/276/effects.js';
import { createState } from '../../../public/js/battlesim/books/276/state.js';

function fixture(data, pick = 0) {
  const outcomes = [];
  const logs = [];
  const table = Array.from({ length: 10 }, () => Array.from({ length: 13 }, () => [1, 5]));
  table[9][12] = ['K', 0];
  const context = {
    COMBAT_TABLE: table, MEDI_KIT_HEAL,
    _appendLog: (_, key) => logs.push(key),
    _data: () => data,
    _recordOutcome: (_, outcome) => outcomes.push(outcome),
    _renderAll() {},
    escapeHtml: value => value,
    saveState() {},
    t: key => key,
  };
  const combat = createCombat(() => context);
  Object.assign(context, combat, { _pick10: () => pick });
  return { combat, outcomes, logs, effects: createEffects(() => context) };
}

test('English and Bulgarian runs have independent slots and keep legacy history', () => {
  const history = [{ enemy: 'Bronx', outcome: 'win' }];
  const run = { sim276: { rolled: true, history, healingPotionUsed: true } };
  const english = createState(() => ({ currentPlaythrough: () => run, stateKey: 'sim276' }))._data();
  const bulgarian = createState(() => ({ currentPlaythrough: () => run, stateKey: 'sim3932' }))._data();
  assert.equal(english.history, history);
  assert.equal(english.mediKitUnits, 0);
  assert.deepEqual(bulgarian.history, []);
  assert.notEqual(english, bulgarian);
});

test('medi-kit units restore three points up to starting Endurance', () => {
  const data = { rolled: true, mediKitUnits: 3, endurance: 20, enduranceInitial: 25 };
  const { effects } = fixture(data);
  effects._useMediKit();
  assert.equal(data.endurance, 23);
  effects._useMediKit();
  effects._useMediKit();
  assert.equal(data.endurance, 25);
  assert.equal(data.mediKitUnits, 1);
});

test('Copperhead applies the opening penalty and suppresses weapon bonuses for two rounds', () => {
  const data = {
    combatSkill: 16, attackModifier: 0, weaponBonus: 2, roundsThisBattle: 0,
    enemy: { rules: { unarmedRounds: 2, openingRounds: 2, openingSkillModifier: -2 } },
  };
  const { combat } = fixture(data);
  assert.equal(combat._effectiveSkill(data), 14);
  data.roundsThisBattle = 1;
  assert.equal(combat._effectiveSkill(data), 14);
  data.roundsThisBattle = 2;
  assert.equal(combat._effectiveSkill(data), 18);
});

test('B-52 applies Kate’s help starting in the third round', () => {
  const data = {
    combatSkill: 16, attackModifier: 0, weaponBonus: 2, roundsThisBattle: 1,
    enemy: { rules: { delayedSkillModifier: { round: 3, value: 2 } } },
  };
  const { combat } = fixture(data);
  assert.equal(combat._effectiveSkill(data), 18);
  data.roundsThisBattle++;
  assert.equal(combat._effectiveSkill(data), 20);
});

test('opening protection applies only to its specified side and expires on time', () => {
  for (const [rules, protectedPlayer, protectedEnemy] of [
    [{ preventPlayerLossRounds: 2 }, 20, 18],
    [{ preventEnemyLossRounds: 2 }, 10, 20],
  ]) {
    const data = {
      rolled: true, combatSkill: 15, attackModifier: 0, weaponBonus: 0, endurance: 20,
      enduranceInitial: 20, roundsThisBattle: 0,
      enemy: { name: 'Opponent', skill: 15, endurance: 20, enduranceMax: 20, rules },
    };
    const { combat } = fixture(data);
    combat._runRound();
    combat._runRound();
    assert.equal(data.endurance, protectedPlayer);
    assert.equal(data.enemy.endurance, protectedEnemy);
    combat._runRound();
    assert.equal(data.endurance, protectedPlayer - 5);
    assert.equal(data.enemy.endurance, protectedEnemy - 1);
  }
});

test('evasion keeps the opponent’s Endurance and only records a fatal escape attempt', () => {
  const encounter = roundsThisBattle => ({
    rolled: true, combatSkill: 15, attackModifier: 0, weaponBonus: 0, endurance: 20,
    enduranceInitial: 20, roundsThisBattle,
    enemy: { name: 'Chinatown', skill: 15, endurance: 20, enduranceMax: 20, rules: { canEvade: true } },
  });
  const beforeCombat = encounter(0);
  const first = fixture(beforeCombat);
  first.combat._evade();
  assert.equal(beforeCombat.encounterResolved, true);
  assert.equal(beforeCombat.roundsThisBattle, 0);
  assert.equal(beforeCombat.endurance, 20);
  assert.deepEqual(first.outcomes, []);

  const duringCombat = encounter(1);
  const second = fixture(duringCombat);
  second.combat._evade();
  second.combat._evade();
  assert.equal(duringCombat.roundsThisBattle, 2);
  assert.equal(duringCombat.endurance, 15);
  assert.equal(duringCombat.enemy.endurance, 20);
  assert.deepEqual(second.outcomes, []);

  const fatal = { ...encounter(1), endurance: 4 };
  const third = fixture(fatal);
  third.combat._evade();
  assert.equal(fatal.endurance, 0);
  assert.equal(fatal.enemy.endurance, 20);
  assert.deepEqual(third.outcomes, ['loss']);
});

test('Skunk can be evaded only before fighting the first round', () => {
  const data = {
    rolled: true, combatSkill: 16, attackModifier: 0, weaponBonus: 0, endurance: 20,
    enduranceInitial: 20, roundsThisBattle: 0,
    enemy: { name: 'Skunk', skill: 12, endurance: 20, enduranceMax: 20,
      rules: { canEvade: true, latestEvasionRound: 1 } },
  };
  const { combat } = fixture(data);
  assert.equal(combat.canEvade(data), true);
  combat._runRound();
  assert.equal(combat.canEvade(data), false);
  combat._evade();
  assert.equal(data.encounterResolved, undefined);
  assert.equal(data.roundsThisBattle, 1);
});

test('California Countdown coyote allows evasion and weapons starting in round three', () => {
  const data = {
    rolled: true, combatSkill: 16, attackModifier: 0, weaponBonus: 2,
    endurance: 25, enduranceInitial: 25, roundsThisBattle: 0,
    enemy: { name: 'Coyote', skill: 14, endurance: 19, enduranceMax: 19,
      rules: { canEvade: true, earliestEvasionRound: 2, unarmedRounds: 2 } },
  };
  const { combat, outcomes } = fixture(data);
  combat._evade();
  assert.equal(data.roundsThisBattle, 0);
  assert.equal(combat._effectiveSkill(data), 16);
  combat._runRound();
  assert.equal(combat.canEvade(data), false);
  combat._runRound();
  assert.equal(combat.canEvade(data), true);
  assert.equal(combat._effectiveSkill(data), 18);
  combat._evade();
  assert.equal(data.encounterResolved, true);
  assert.equal(data.enemy.endurance, 17);
  assert.equal(data.endurance, 10);
  assert.deepEqual(outcomes, []);
});

test('Deacon Blue ends at four unresolved rounds and can still be defeated in round four', () => {
  const encounter = endurance => ({
    rolled: true, combatSkill: 16, attackModifier: 0, weaponBonus: 2,
    endurance: 29, enduranceInitial: 29, roundsThisBattle: 0,
    enemy: { name: 'Deacon Blue', skill: 16, endurance, enduranceMax: endurance,
      rules: { roundLimit: 4 } },
  });
  const unresolved = encounter(23);
  const interrupted = fixture(unresolved);
  const defeated = encounter(4);
  const completed = fixture(defeated);
  for (let round = 0; round < 5; round++) {
    interrupted.combat._runRound();
    completed.combat._runRound();
  }
  assert.equal(unresolved.roundsThisBattle, 4);
  assert.equal(unresolved.encounterResolved, true);
  assert.equal(unresolved.enemy.endurance, 19);
  assert.deepEqual(interrupted.outcomes, []);
  assert.ok(interrupted.logs.includes('battlesim276.log.round_limit'));
  assert.equal(defeated.roundsThisBattle, 4);
  assert.deepEqual(completed.outcomes, ['win']);
  assert.ok(!completed.logs.includes('battlesim276.log.round_limit'));
});

test('encounters without printed evasion keep fighting normally', () => {
  const data = {
    rolled: true, combatSkill: 15, attackModifier: 0, weaponBonus: 0, endurance: 20,
    enduranceInitial: 20, roundsThisBattle: 1,
    enemy: { name: 'Kalashnikov', skill: 15, endurance: 20, enduranceMax: 20 },
  };
  const { combat, outcomes } = fixture(data);
  combat._evade();
  assert.equal(data.encounterResolved, undefined);
  assert.equal(data.roundsThisBattle, 1);
  assert.equal(data.endurance, 20);
  assert.deepEqual(outcomes, []);
});

test('section 286 preserves rounds and only records the completed two-opponent encounter', () => {
  const second = { name: 'Catsup', skill: 11, endurance: 20, enduranceMax: 20 };
  const first = { name: 'Lipsyne', skill: 12, endurance: 18, enduranceMax: 18, nextEnemy: second };
  const data = {
    rolled: true, combatSkill: 30, attackModifier: 0, weaponBonus: 2, endurance: 24,
    enduranceInitial: 24, roundsThisBattle: 0, enemy: { ...first }, startingEnemy: first, log: [],
  };
  const { combat, outcomes } = fixture(data);
  combat._runRound();
  assert.equal(data.enemy.name, 'Catsup');
  assert.deepEqual(outcomes, []);
  combat._runRound();
  assert.equal(data.roundsThisBattle, 2);
  assert.deepEqual(outcomes, ['win']);
  combat._resetBattle();
  assert.equal(data.enemy.name, 'Lipsyne');
  assert.equal(data.roundsThisBattle, 0);
});

test('a snake bite is a one-round outcome and leaves Endurance intact', () => {
  const data = {
    rolled: true, combatSkill: 10, attackModifier: 0, weaponBonus: 0, endurance: 20,
    roundsThisBattle: 0, enemy: {
      name: 'Snake', skill: 18, endurance: 11, enduranceMax: 11, rules: { singleExchange: 'compareEnduranceLosses' },
    },
  };
  const { combat, outcomes } = fixture(data, 1);
  combat._runRound();
  combat._runRound();
  assert.equal(data.endurance, 20);
  assert.equal(data.roundsThisBattle, 1);
  assert.deepEqual(outcomes, ['loss']);
});
