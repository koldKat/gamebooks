import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  activeTargets, advanceEternalFight, startEternalFight,
} from '../../../public/js/battlesim/engines/eternal-champions/combat.js';

const ninja = {name: 'Ninja', hp: 8, defence: 3, power: 3};
const wolf = {name: 'Dire Wolf', hp: 12, defence: 3, power: 5, retreatAt: 3};

function start({stats, ...encounter} = {}) {
  return startEternalFight({
    hp: 9, maxHp: 9, power: 3, defence: 3, recovery: 3,
    innerStrength: 5, move: 'powerStrike', ...stats,
  }, {initiative: 'player', mode: 'sequential', opponents: [ninja], ...encounter});
}

const hit = (fight, die, options) => advanceEternalFight(fight, {
  kind: 'attack', target: 0, ...options,
}, () => die);

test('a tie misses and a declared Power Strike spends Inner Strength even on a miss', () => {
  const fight = start();
  const next = hit(fight, 3, {move: true});
  assert.equal(next.player.innerStrength, 4);
  assert.equal(next.opponents[0].hp, 8);
  assert.equal(next.events[0].hit, false);
  assert.equal(fight.player.innerStrength, 5);
  assert.equal(next.turn, 'enemy');
});

test('Monkey Heart adds to the roll and Eagle Claw can stack with Power Strike', () => {
  const monkey = hit(start({stats: {move: 'monkeyHeart'}}), 2, {move: true});
  assert.equal(monkey.opponents[0].hp, 5);
  const stacked = hit(start({stats: {eagleClaw: true}}), 4, {move: true, eagleClaw: true});
  assert.equal(stacked.opponents[0].hp, 2);
  assert.equal(stacked.player.innerStrength, 3);
  assert.throws(() => hit(start({stats: {eagleClaw: true, innerStrength: 1}}), 6, {
    move: true, eagleClaw: true,
  }), /Insufficient/);
});

test('doorway ninjas fight one at a time and the next ninja cannot counter a finishing blow', () => {
  let fight = start({opponents: [ninja, ninja], stats: {power: 5}});
  assert.throws(() => hit(fight, 6, {target: 1}), /Invalid player attack/);
  fight = hit(fight, 6, {move: true});
  fight = advanceEternalFight(fight, {kind: 'enemy'}, () => 4);
  assert.equal(fight.player.hp, 6);
  assert.equal(fight.events.length, 2);
  fight = hit(fight, 6);
  assert.deepEqual(activeTargets(fight), [1]);
  assert.equal(fight.turn, 'player');
  assert.equal(fight.round, 3);
  assert.equal(fight.opponents[1].hp, 8);
});

test('rooftop ninjas each attack first using full Defence, then the player chooses one target', () => {
  const fight = start({
    initiative: 'enemy', mode: 'simultaneous',
    opponents: [ninja, ninja].map(enemy => ({...enemy, defence: 2})),
  });
  const dice = [3, 4];
  const attacked = advanceEternalFight(fight, {kind: 'enemy'}, () => dice.shift());
  assert.deepEqual(attacked.events.map(event => [event.opponent, event.hit]), [[0, false], [1, true]]);
  assert.equal(attacked.player.hp, 6);
  const next = hit(attacked, 3, {target: 1});
  assert.deepEqual(next.opponents.map(enemy => enemy.hp), [8, 5]);
  assert.equal(next.turn, 'enemy');
  assert.equal(next.round, 2);
});

test('the Dire Wolf fight finishes immediately at the printed retreat threshold', () => {
  let fight = start({opponents: [wolf], stats: {power: 4}});
  fight = hit(fight, 6, {move: true});
  fight = advanceEternalFight(fight, {kind: 'enemy'}, () => 1);
  fight = hit(fight, 6);
  assert.equal(fight.opponents[0].hp, 2);
  assert.equal(fight.status, 'win');
  assert.equal(fight.turn, null);
  assert.throws(() => advanceEternalFight(fight, {kind: 'enemy'}), /No active battle/);
});

test('a lethal enemy-first strike ends the battle with no player attack', () => {
  const fight = start({
    initiative: 'enemy', mode: 'simultaneous', opponents: [ninja, ninja], stats: {hp: 2},
  });
  const next = advanceEternalFight(fight, {kind: 'enemy'}, () => 6);
  assert.equal(next.status, 'loss');
  assert.equal(next.player.hp, 0);
  assert.equal(next.events.length, 1);
  assert.throws(() => hit(next, 6), /No active battle/);
});

test('the force shield absorbs one point from each hit including boosted attacks', () => {
  const captain = {...ninja, hp: 9, damageAbsorption: 1};
  const ordinary = hit(start({opponents: [captain]}), 6);
  const boosted = hit(start({opponents: [captain]}), 6, {move: true});
  const absorbed = hit(start({opponents: [captain], stats: {power: 1}}), 6);
  assert.equal(ordinary.events[0].damage, 2);
  assert.equal(boosted.events[0].damage, 4);
  assert.equal(absorbed.events[0].damage, 0);
  assert.equal(absorbed.opponents[0].hp, 9);
});

test('Trident intervenes after three complete rounds only if the champion survives', () => {
  const captain = {...ninja, hp: 9, damageAbsorption: 1};
  const setup = {opponents: [captain], assist: {name: 'Trident', afterRounds: 3}};
  let fight = start(setup);
  for (let round = 1; round <= 2; round++) {
    fight = hit(fight, 6);
    fight = advanceEternalFight(fight, {kind: 'enemy'}, () => 1);
    assert.equal(fight.status, 'fighting');
    assert.equal(fight.round, round + 1);
  }
  fight = hit(fight, 6);
  assert.equal(fight.status, 'fighting');
  assert.equal(fight.turn, 'enemy');
  const assisted = advanceEternalFight(fight, {kind: 'enemy'}, () => 1);
  assert.equal(assisted.status, 'win');
  assert.equal(assisted.round, 3);
  assert.equal(assisted.opponents[0].hp, 0);
  assert.equal(assisted.events.at(-1).name, 'Trident');
  const defeated = advanceEternalFight({...fight, player: {...fight.player, hp: 3}}, {kind: 'enemy'}, () => 6);
  assert.equal(defeated.status, 'loss');
  assert.equal(defeated.events.at(-1).kind, 'attack');
});

test('Revitalize and the two-use medical kit restore only lost Life Points', () => {
  const fight = start({stats: {hp: 2, recovery: 4, move: 'revitalize', medkitUses: 2}});
  const revitalized = advanceEternalFight(fight, {kind: 'revitalize'});
  assert.equal(revitalized.player.innerStrength, 4);
  assert.equal(revitalized.player.hp, 6);
  const healed = advanceEternalFight(revitalized, {kind: 'medkit'});
  assert.equal(healed.player.hp, 9);
  assert.equal(healed.player.medkitUses, 1);
  assert.throws(() => advanceEternalFight(healed, {kind: 'medkit'}), /Life Points are full/);
  const high = start({stats: {hp: 8, medkitUses: 1}});
  assert.equal(advanceEternalFight(high, {kind: 'medkit'}).events[0].amount, 1);
  assert.throws(() => advanceEternalFight(start({stats: {hp: 8}}), {kind: 'medkit'}), /exhausted/);
});
