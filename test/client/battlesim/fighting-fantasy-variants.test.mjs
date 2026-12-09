import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as combat from '../../../public/js/battlesim/engines/fighting-fantasy/core.js';

const hero = changes => ({
  skill: 6, skillInitial: 12, stamina: 12, staminaInitial: 24,
  luck: 6, luckInitial: 12, gold: 0, provisions: 0,
  potion: 'skill', potionUses: 0, attackModifier: 0,
  nextFightPenalty: 0, items: {}, ...changes,
});
const entry = changes => ({
  section: 'test', label: 'Test encounter', win: '100',
  enemies: [{name: 'Opponent', skill: 6, stamina: 10}], ...changes,
});
function dice(values) {
  let index = 0;
  return () => {
    assert.ok(index < values.length, 'Unexpected die roll');
    return values[index++];
  };
}

test('one winning round against an unwoundable foe triggers the printed escape Luck check', () => {
  for (const [luckDice, destination, status] of [[[1, 1], '401', 'escaped'], [[6, 6], '263', 'routed']]) {
    let fight = combat.startFight(hero(), entry({
      enemies: [{name: 'Ghost', skill: 8, stamina: 0}], unwoundable: true,
      firstWinningRoundLuck: {lucky: '401', unlucky: '263'},
    }));
    fight = combat.roundFight(fight, [], dice([1, 1, 6, 6, ...luckDice]));
    assert.equal(fight.status, status);
    assert.equal(fight.destination, destination);
    assert.equal(fight.character.luck, 5);
    assert.equal(fight.enemies[0].stamina, 1);
    assert.equal(fight.pending, null);
  }
});

test('equipment can reduce an entry wound without changing regular combat damage', () => {
  const encounter = entry({entry: {stamina: 3, staminaReduction: {item: 'helmet', amount: 2}}});
  for (const [helmet, remaining] of [[false, 9], [true, 11]]) {
    const character = hero({items: {helmet}});
    assert.equal(combat.startFight(character, encounter).character.stamina, remaining);
    assert.equal(combat.startFight(character, encounter, {applyEntry: false}).character.stamina, 12);
  }
});

test('a printed wound may lower enemy Skill as well as Stamina', () => {
  let fight = combat.startFight(hero(), entry({outgoingDamage: 4, outgoingEnemySkillLoss: 2}));
  fight = combat.resolveWound(combat.roundFight(fight, [], dice([1, 1, 6, 6])));
  assert.equal(fight.enemies[0].skill, 4);
  assert.equal(fight.enemies[0].stamina, 6);
});

test('a wound limit with a destination routes a living player instead of killing them', () => {
  let fight = combat.startFight(hero(), entry({incomingWoundLimit: {count: 2, destination: '352'}}));
  for (let i = 0; i < 2; i++) fight = combat.resolveWound(combat.roundFight(fight, [], dice([6, 6, 1, 1])));
  assert.equal(fight.character.stamina, 8);
  assert.equal(fight.status, 'routed');
  assert.equal(fight.destination, '352');
});

test('a swarm uses Skill and a die to remove foes, with no damage after the final kill', () => {
  let fight = combat.startFight(hero(), entry({
    enemies: [{name: 'Rats', skill: 0, stamina: 21}],
    countCombat: {dice: 1, addSkill: true, damageIfAnySurvive: 1},
  }));
  fight = combat.roundFight(fight, [], dice([6]));
  assert.equal(fight.enemies[0].stamina, 9);
  assert.equal(fight.character.stamina, 11);
  fight = combat.roundFight(fight, [], dice([3]));
  assert.equal(fight.status, 'win');
  assert.equal(fight.character.stamina, 11);
});

test('a rolled swarm applies attrition before the second attack and routes surviving foes', () => {
  let fight = combat.startFight(hero(), entry({
    enemies: [{name: 'Grubs', skill: 0, stamina: 12}],
    countCombat: {startingDieBonus: 6, dice: 2, damagePerSurvivorBeforeRound: 1,
      routeAfterRounds: {rounds: 2, destination: '63'}},
  }), {}, dice([4]));
  assert.equal(fight.enemies[0].stamina, 10);
  fight = combat.roundFight(fight, [], dice([1, 2]));
  assert.equal(fight.character.stamina, 12);
  fight = combat.roundFight(fight, [], dice([1, 1]));
  assert.equal(fight.character.stamina, 5);
  assert.equal(fight.enemies[0].stamina, 5);
  assert.equal(fight.status, 'routed');
  assert.equal(fight.destination, '63');
});

test('a second enemy attack can wound independently without granting a second player attack', () => {
  let fight = combat.startFight(hero(), entry({secondEnemyAttack: true}));
  fight = combat.roundFight(fight, [], dice([6, 6, 3, 3, 5, 5]));
  assert.equal(fight.pending.direction, 'incoming');
  fight = combat.resolveWound(fight);
  assert.equal(fight.pending.direction, 'incoming');
  fight = combat.resolveWound(fight);
  assert.equal(fight.round, 1);
  assert.equal(fight.character.stamina, 8);
  assert.equal(fight.enemies[0].stamina, 10);
  assert.equal(fight.pending, null);
});

test('a named ally strikes independently without becoming a target', () => {
  let fight = combat.startFight(hero(), entry({fixedAllyAttack: {name: 'Littlebig', allySkill: 8}}));
  fight = combat.roundFight(fight, [], dice([4, 4, 2, 2, 6, 6]));
  assert.equal(fight.enemies[0].stamina, 8);
  assert.equal(fight.pending.direction, 'incoming');
  fight = combat.resolveWound(fight);
  assert.equal(fight.character.stamina, 10);
  assert.equal(fight.status, 'active');
});

test('fixed starting scores do not roll dice or grant starting supplies', () => {
  const character = combat.newCharacter({
    gold: 0, provisions: 0, noStartingPotion: true,
    fixedScores: {skill: 6, stamina: 12, luck: 6},
  }, () => assert.fail('Fixed scores must not roll dice'));
  assert.deepEqual(
    [character.skill, character.skillInitial, character.stamina,
      character.staminaInitial, character.luck, character.luckInitial,
      character.gold, character.provisions, character.potionUses],
    [6, 6, 12, 12, 6, 6, 0, 0, 0],
  );
});

test('a living player at a printed Stamina threshold is routed, not killed', () => {
  let fight = combat.startFight(hero({stamina: 10}), entry({
    stopAtPlayerStamina: {value: 8, destination: '149'},
  }));
  fight = combat.roundFight(fight, [], dice([6, 6, 1, 1]));
  assert.equal(fight.status, 'active');
  fight = combat.resolveWound(fight);
  assert.equal(fight.character.stamina, 8);
  assert.equal(fight.status, 'routed');
  assert.equal(fight.destination, '149');
});

test('a fatal wound remains a loss even when a withdrawal threshold exists', () => {
  let fight = combat.startFight(hero({stamina: 5}), entry({
    incomingDamage: 6, stopAtPlayerStamina: {value: 4, destination: '272'},
  }));
  fight = combat.resolveWound(combat.roundFight(fight, [], dice([6, 6, 1, 1])));
  assert.equal(fight.character.stamina, 0);
  assert.equal(fight.status, 'loss');
});

test('three-point wounds retain their printed base and optional Luck adjustments', () => {
  for (const [useLuck, rolls, damage] of [
    [false, [], 3], [true, [1, 1], 2], [true, [6, 6], 4],
  ]) {
    let fight = combat.startFight(hero(), entry({incomingDamage: 3}));
    fight = combat.roundFight(fight, [], dice([6, 6, 1, 1]));
    assert.deepEqual(combat.pendingWoundValues(fight), {damage: 3, lucky: 2, unlucky: 4});
    fight = combat.resolveWound(fight, useLuck, dice(rolls));
    assert.equal(fight.character.stamina, 12 - damage);
  }
});

test('independent simultaneous attacks reroll the player against each opponent', () => {
  let fight = combat.startFight(hero(), entry({
    simultaneous: true, independentPlayerAttacks: true,
    enemies: [{name: 'First', skill: 6, stamina: 10}, {name: 'Second', skill: 6, stamina: 10}],
  }));
  fight = combat.roundFight(fight, [], dice([1, 1, 6, 6]));
  fight = combat.resolveWound(fight);
  assert.equal(fight.enemies[0].stamina, 8);
  fight = combat.roundFight(fight, [], dice([6, 6, 1, 1]));
  assert.equal(fight.pending.direction, 'incoming');
  fight = combat.resolveWound(fight);
  assert.equal(fight.character.stamina, 10);
  assert.equal(fight.enemies[1].stamina, 10);
  assert.equal(fight.round, 1);
});

test('existing simultaneous encounters keep their shared player roll by default', () => {
  let fight = combat.startFight(hero(), entry({
    simultaneous: true,
    enemies: [{name: 'First', skill: 6, stamina: 10}, {name: 'Second', skill: 6, stamina: 10}],
  }));
  fight = combat.roundFight(fight, [], dice([6, 6, 1, 1]));
  fight = combat.resolveWound(fight);
  fight = combat.roundFight(fight, [], dice([1, 1]));
  assert.equal(fight.pending, null);
  assert.equal(fight.enemies[1].stamina, 10);
  assert.equal(fight.character.stamina, 12);
});

test('a chosen group target cannot end combat while other opponents remain', () => {
  let fight = combat.startFight(hero(), entry({
    simultaneous: true, independentPlayerAttacks: true, activeOpponents: 2,
    enemies: [
      {name: 'First', skill: 6, stamina: 10},
      {name: 'Second', skill: 6, stamina: 2},
      {name: 'Waiting', skill: 6, stamina: 10},
    ],
  }));
  assert.throws(() => combat.selectFightTarget(fight, 2));
  fight = combat.selectFightTarget(fight, 1);
  fight = combat.roundFight(fight, [], dice([1, 1, 6, 6]));
  assert.equal(fight.enemies[0].stamina, 10);
  assert.throws(() => combat.selectFightTarget(fight, 0));
  fight = combat.roundFight(fight, [], dice([1, 1, 6, 6]));
  fight = combat.resolveWound(fight);
  assert.equal(fight.enemies[1].stamina, 0);
  assert.equal(fight.target, 0);
  assert.equal(fight.status, 'active');
  assert.equal(combat.selectFightTarget(fight, 2).target, 2);
});

test('cumulative poison can be applied once without costing extra Stamina', () => {
  let fight = combat.startFight(hero({poison:5}), entry({
    poisonLimit:18,
    incomingPoisonPoints:{amount:1, once:true},
  }));
  for (let round=0; round<2; round++) {
    fight = combat.resolveWound(combat.roundFight(fight, [], dice([6, 6, 1, 1])));
    assert.equal(fight.character.poison, 6);
  }
  assert.equal(fight.character.stamina, 8);
});

test('a poison check routes a bite on equality and adds poison only when passed', () => {
  const config=entry({
    poisonLimit:18,
    incomingPoisonCheck:{destination:'59'},
    incomingPoisonPoints:{amount:1},
  });
  const fight = combat.roundFight(combat.startFight(hero({poison:7}), config), [], dice([6, 6, 1, 1]));
  const onThreshold = combat.resolveWound(fight, false, dice([3, 4]));
  assert.equal(onThreshold.status, 'routed');
  assert.equal(onThreshold.destination, '59');
  assert.equal(onThreshold.character.poison, 7);
  const survived = combat.resolveWound(fight, false, dice([4, 4]));
  assert.equal(survived.status, 'active');
  assert.equal(survived.character.poison, 8);
});

test('poison gained on entry or victory can end the fight at the printed limit', () => {
  let fight = combat.startFight(hero({poison:17}), entry({poisonLimit:18, entry:{poisonPoints:1}}));
  assert.equal(fight.status, 'loss');
  assert.equal(fight.character.stamina, 12);
  fight = combat.startFight(hero({poison:14}), entry({
    poisonLimit:18,
    victoryPoisonPoints:4,
    enemies:[{name:'Opponent',skill:1,stamina:2}],
  }));
  fight = combat.resolveWound(combat.roundFight(fight, [], dice([1, 1, 6, 6])));
  assert.equal(fight.status, 'loss');
  assert.equal(fight.character.poison, 18);
  assert.equal(fight.destination, null);
});

test('scales absorb one point from an edged wound on five or six only', () => {
  const withScales = {edgedArmourSave:{item:'scales',minimum:5}};
  function wound(edgedWeapon, roll) {
    const fight = combat.startFight(hero({items:{scales:true}}), entry({
      enemies:[{name:'Opponent',skill:6,stamina:10,edgedWeapon}], ...withScales,
    }));
    return combat.resolveWound(combat.roundFight(fight, [], dice([6, 6, 1, 1])), false, dice(roll)).character.stamina;
  }
  assert.equal(wound(true,[5]),11);
  assert.equal(wound(true,[4]),10);
  assert.equal(wound(false,[]),10);
});
