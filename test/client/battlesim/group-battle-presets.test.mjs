import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyGroupBattlePreset, createCombat } from '../../../public/js/battlesim/engines/fighting-fantasy/group-battle-combat.js';

function encounter(rules, { stamina = 10, rolls = [] } = {}) {
  const battle = {
    player: { skill: 7, stamina: 12, staminaInitial: 12, luck: 8, playerWoundDamage: 2, enemyWoundDamage: 2 },
    enemy: { name: 'Opponent', skill: 7, stamina, staminaMax: stamina },
    extraAttackers: 0,
    pendingLuckQueue: [],
    roundsThisBattle: 0,
    history: [],
    log: [],
  };
  const context = {
    MAX_EXTRA_ATTACKERS: 1,
    SIDE_WOUND_DMG: 2,
    _data: () => battle,
    _notReady: () => false,
    _appendLog: (state, line) => state.log.push(line),
    _recordOutcome: (state, outcome) => state.history.push(outcome),
    _renderAll() {},
    saveState() {},
    escapeHtml: text => text,
    t: key => key,
  };
  const combat = createCombat(() => context);
  Object.assign(context, combat, {
    _roll2d6: () => {
      assert.ok(rolls.length, 'Unexpected dice roll');
      return rolls.shift();
    },
  });
  applyGroupBattlePreset(battle, rules);
  return { battle, combat };
}

test('Poltergeist rounds dodge or deal one point and end without a recorded victory', () => {
  const { battle, combat } = encounter({ roundLimit: 3, untouchable: true, enemyWoundDamage: 1 },
    { stamina: 0, rolls: [9, 3, 5, 5, 3, 9] });
  combat._runRound();
  combat._runRound();
  combat._runRound();
  combat._runRound();
  assert.equal(battle.roundsThisBattle, 3);
  assert.equal(battle.player.stamina, 11);
  assert.equal(battle.enemy.stamina, 0);
  assert.equal(battle.encounterProgress.stopped, true);
  assert.deepEqual(battle.pendingLuckQueue, []);
  assert.deepEqual(battle.history, []);
  combat._resetBattle();
  assert.equal(battle.encounterProgress.stopped, false);
});

test('Scitalis keeps hold until the first winning exchange and takes damage only afterward', () => {
  const { battle, combat } = encounter({ openingRestraint: true }, { rolls: [3, 9, 9, 3, 9, 3] });
  combat._runRound();
  assert.equal(battle.player.stamina, 10);
  assert.deepEqual(battle.pendingLuckQueue, []);
  combat._runRound();
  assert.equal(battle.enemy.stamina, 10);
  assert.equal(battle.encounterProgress.escapedRestraint, true);
  combat._runRound();
  assert.equal(battle.enemy.stamina, 8);
});

test('counts landed enemy hits toward paralysis and only boosts the next exchange', () => {
  const { battle, combat } = encounter({ enemyHitLimit: 2, nextEnemyAttackBoost: 1 },
    { rolls: [3, 9, 8, 7, 3, 9] });
  combat._runRound();
  assert.equal(battle.encounterProgress.enemyAttackBoost, 1);
  combat._skipLuck();
  combat._runRound();
  assert.equal(battle.enemy.stamina, 10);
  assert.equal(battle.encounterProgress.enemyAttackBoost, 0);
  combat._runRound();
  assert.equal(battle.encounterProgress.enemyHits, 2);
  assert.equal(battle.encounterProgress.stopped, true);
  assert.deepEqual(battle.history, []);
});

test('simultaneous opponents can both wound the player, but only the chosen target takes damage', () => {
  const { battle, combat } = encounter({
    group: { simultaneous: true, opponents: [{ name: 'Reserve', skill: 5, stamina: 4 }] },
  }, { rolls: [9, 3, 3, 9, 9, 3, 9, 3] });
  combat._swapGroupTarget();
  combat._runRound();
  assert.equal(battle.enemy.name, 'Reserve');
  assert.equal(battle.enemy.stamina, 2);
  assert.equal(battle.encounterProgress.opponents[0].stamina, 10);
  assert.equal(battle.player.stamina, 10);
  assert.equal(battle.pendingLuckQueue[1].name, 'Opponent');
  combat._swapGroupTarget();
  assert.equal(battle.enemy.name, 'Reserve');
  combat._skipLuck();
  combat._skipLuck();
  combat._runRound();
  assert.equal(battle.enemy.name, 'Opponent');
  assert.deepEqual(battle.history, []);
});

test('a count of three rounds spans the whole sequential group', () => {
  const { battle, combat } = encounter({
    roundLimit: 3,
    group: { simultaneous: false, opponents: [{ name: 'Reserve', skill: 6, stamina: 6 }] },
  }, { stamina: 2, rolls: [9, 3, 5, 6, 5, 6] });
  combat._runRound();
  assert.equal(battle.enemy.name, 'Reserve');
  combat._runRound();
  combat._runRound();
  combat._runRound();
  assert.equal(battle.roundsThisBattle, 3);
  assert.equal(battle.encounterProgress.stopped, true);
  assert.deepEqual(battle.history, []);
  combat._resetBattle();
  assert.equal(battle.enemy.name, 'Opponent');
  assert.equal(battle.encounterProgress.opponents[0].stamina, 6);
});

test('the servants get one round only if the dog is defeated within three rounds', () => {
  const rules = {
    group: {
      simultaneous: false, openingRounds: 3, reserveRounds: 1,
      opponents: [{ name: 'Servants', skill: 7, stamina: 9 }],
    },
  };
  const wins = encounter(rules, { stamina: 6, rolls: [9, 3, 9, 3, 9, 3, 5, 5] });
  for (let i = 0; i < 3; i++) {
    wins.combat._runRound();
    wins.combat._skipLuck();
  }
  assert.equal(wins.battle.enemy.name, 'Servants');
  wins.combat._runRound();
  wins.combat._runRound();
  assert.equal(wins.battle.roundsThisBattle, 4);
  assert.deepEqual(wins.battle.history, []);

  const ties = encounter(rules, { stamina: 7, rolls: [5, 5, 5, 5, 5, 5] });
  for (let i = 0; i < 4; i++) ties.combat._runRound();
  assert.equal(ties.battle.roundsThisBattle, 3);
  assert.equal(ties.battle.enemy.name, 'Opponent');
  assert.equal(ties.battle.encounterProgress.stopped, true);
});

test('the patrol permits escape after an unwounded round without recording a victory', () => {
  const { battle, combat } = encounter({
    group: { simultaneous: true, escapeWhenUnhurt: true, opponents: [{ name: 'Guard', skill: 7, stamina: 5 }] },
  }, { rolls: [5, 5, 3, 9, 5, 5, 5, 5] });
  combat._escapeGroup();
  assert.equal(battle.encounterProgress.stopped, false);
  combat._runRound();
  combat._skipLuck();
  combat._escapeGroup();
  assert.equal(battle.encounterProgress.stopped, false);
  combat._runRound();
  combat._escapeGroup();
  assert.equal(battle.encounterProgress.stopped, true);
  assert.deepEqual(battle.history, []);
});

test('double one requires a Luck test before the footpad round can proceed', () => {
  const rules = { disarmOnDoubleOne: true };
  const lucky = encounter(rules, { rolls: [2, 6, 3] });
  lucky.combat._runRound();
  lucky.combat._skipLuck();
  assert.equal(lucky.battle.pendingLuckQueue[0].kind, 'avoid-disarm');
  assert.equal(lucky.battle.roundsThisBattle, 0);
  lucky.combat._testLuck();
  assert.equal(lucky.battle.roundsThisBattle, 1);
  assert.equal(lucky.battle.player.luck, 7);
  assert.equal(lucky.battle.player.stamina, 10);
  assert.equal(lucky.battle.encounterProgress.stopped, false);

  const unlucky = encounter(rules, { rolls: [2, 9] });
  unlucky.combat._runRound();
  unlucky.combat._testLuck();
  unlucky.combat._runRound();
  assert.equal(unlucky.battle.roundsThisBattle, 0);
  assert.equal(unlucky.battle.encounterProgress.stopped, true);
  assert.deepEqual(unlucky.battle.history, []);
});
