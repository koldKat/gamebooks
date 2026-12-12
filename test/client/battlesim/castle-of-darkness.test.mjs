import assert from 'node:assert/strict';
import test from 'node:test';
import {
  castleAttacks, castleDamage, castleTargets, createCastleFight,
  resolveCastleInitiative, rollCastleRound, rollCastleWaves,
} from '../../../public/js/battlesim/engines/grailquest/castle-of-darkness.js';

const pip = { life: 48, maxLife: 48, hit: 4, bonus: 5, armour: 2, swordDrawn: true,
  boltsRight: 5, boltsLeft: 5, fireballs: 2 };
const enemy = { name: 'Guard', life: 20, hit: 7, bonus: 2, armour: 0 };
const fixed = (...dice) => {
  let index = 0;
  return () => {
    assert.ok(index < dice.length, 'unexpected extra roll');
    return (dice[index++] - 0.5) / 6;
  };
};

test('Castle damage uses points above six separately from the required hit', () => {
  assert.equal(castleDamage(4, 4, 5, 2), 3);
  assert.equal(castleDamage(3, 4, 5, 0), 0);
  assert.equal(castleDamage(10, 4, 5, 2), 7);
});

test('initiative ties stay unresolved, and fixed-initiative variants require a selection', () => {
  const fight = createCastleFight({enemies: [enemy], initiativeDice: 1}, pip, null, fixed(4, 4));
  assert.equal(rollCastleRound(fight, 0), null);
  resolveCastleInitiative(fight, fixed(4, 2));
  assert.equal(fight.first, 'player');
  const encounter = {enemies: [enemy], variants: [{id:'from-82', rules:{ first:'enemy' }}]};
  assert.throws(() => createCastleFight(encounter, pip), /situation/);
  assert.equal(createCastleFight(encounter, pip, 'from-82').first, 'enemy');
});

test('only natural kills remove undead, and each remaining zombie attacks', () => {
  const undead = { ...enemy, life: null, naturalKill: 9, bonus: 0 };
  const fight = createCastleFight({enemies: Array.from({length:6}, () => undead),
    first:'player', playerAttacks:2}, pip);
  const events = rollCastleRound(fight, 0, 'melee', fixed(4,5,4,4, 1,1,1,1,1,1,1,1,1,1));
  assert.deepEqual(events.filter(e => e.kind === 'player').map(e => [e.index,e.defeated]), [[0,true],[1,false]]);
  assert.deepEqual(events.filter(e => e.kind === 'enemy').map(e => e.index), [1,2,3,4,5]);
  assert.equal(castleTargets(fight).length, 5);
  assert.equal(fight.foes[0].life, null);
});

test('the opening scrap is nonlethal and stops on ten points lost', () => {
  const fight = createCastleFight({enemies: [enemy], first:'player',
    unarmed:true, lossLimit:10, noseHit:8, noseMultiplier:2}, pip);
  rollCastleRound(fight, 0, 'nose', fixed(6,5));
  assert.equal(fight.status, 'win');
  assert.equal(fight.enemyLoss, 10);
  assert.equal(fight.foes[0].life, 10);
});

test('serpent hits and vampire hit streaks are lethal even through armour', () => {
  const protectedPip = {...pip, armour:60};
  const snake = createCastleFight({enemies:[{...enemy,hit:6,lethalHit:true}],first:'enemy'}, protectedPip);
  rollCastleRound(snake, 0, 'melee', fixed(3,3));
  assert.equal(snake.player.life, 0);
  const vampire = createCastleFight({enemies:[{...enemy,lethalStreak:2}],first:'enemy'}, protectedPip);
  for (const [a,b] of [[4,3],[2,2],[4,3]]) rollCastleRound(vampire, 0, 'melee', fixed(a,b,1,1));
  assert.equal(vampire.player.life, 48);
  rollCastleRound(vampire, 0, 'melee', fixed(4,3));
  assert.equal(vampire.status, 'loss');
});

test('every third successful spider hit requires a poison save', () => {
  const spider = createCastleFight({enemies:[{...enemy,hit:4,venomEvery:3,venomSave:6}],first:'enemy'}, pip);
  for (let turn = 0; turn < 2; turn++) rollCastleRound(spider, 0, 'melee', fixed(2,2,1,1));
  const events = rollCastleRound(spider, 0, 'melee', fixed(2,2,2,3));
  assert.deepEqual(events.find(event => event.kind === 'venom'), {kind:'venom',roll:5,lethal:true});
  assert.equal(spider.status, 'loss');
});

test('ranged opening and charged spell counters use printed fixed damage', () => {
  const dream = createCastleFight({enemies:[enemy],first:'player',dream:true,
    arrows:{count:7,hit:7,damage:10}}, pip);
  for (let shot = 0; shot < 7; shot++) {
    assert.deepEqual(castleAttacks(dream), ['arrow']);
    assert.equal(rollCastleRound(dream, 0, 'arrow', fixed(2,2)).length, 1);
  }
  const after = rollCastleRound(dream, 0, 'melee', fixed(4,4,4,4));
  assert.deepEqual(after.map(e => e.kind), ['player','enemy']);
  const fight = createCastleFight({
    enemies: [{ ...enemy, life:150, bolts:{count:10,hit:5,damage:10}}],
    first:'player', magic:{boltDamage:10,fireballHit:6,fireballDamage:75},
  }, pip);
  rollCastleRound(fight, 0, 'right', fixed(2,3));
  assert.equal(fight.player.boltsRight, 4);
  assert.equal(fight.foes[0].life, 140);
  assert.equal(fight.foes[0].boltsLeft, 9);
  assert.equal(fight.player.life, 38);
  rollCastleRound(fight, 0, 'fireball', fixed(3,3,1,1));
  assert.equal(fight.foes[0].life, 65);
  assert.equal(fight.player.fireballs, 1);
});

test('dream wave duel halves current life and leaves printed ties undecided', () => {
  const hero = {...pip,life:41};
  const encounter = {enemies:[{...enemy, life:null}],waveDuel:true,dream:true};
  const fight = createCastleFight(encounter, hero);
  rollCastleWaves(fight, fixed(5,2));
  assert.equal(fight.player.life, 20.5);
  const tie = createCastleFight(encounter, hero);
  rollCastleWaves(tie, fixed(3,3));
  assert.equal(tie.status, 'tie');
  assert.equal(tie.player.life, 41);
});
