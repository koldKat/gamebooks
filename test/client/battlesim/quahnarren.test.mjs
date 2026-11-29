import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advanceFight, canAskForAssistance, startFight} from '../../../public/js/battlesim/engines/quahnarren/combat.js';

const stats = {expertise: 8, armour: 5, perception: 7, health: 35};
const bandit = {name: 'Bandit', ...stats};
const dice = (...rolls) => () => {
  assert.ok(rolls.length, 'unexpected extra roll');
  return rolls.shift();
};
const start = (setup = {}, roll) => startFight({name: 'Test encounter', player: stats, opponents: [bandit], ...setup}, roll);
const roll = (fight, ...values) => advanceFight(fight, 'roll', dice(...values));
const strike = fight => roll(fight, 1, 1, 5, 5, 3, 3);
const suffer = (fight, ...heavy) => roll(fight, 5, 5, 1, 1, 3, 3, ...heavy);
const block = fight => roll(fight, 5, 5, 1, 1, 2, 3);

test('a speed tie does not advance the round and armor ties block', () => {
  const fight = start();
  const tied = roll(fight, 3, 3, 2, 4);
  assert.equal(tied.rounds, 0);
  assert.equal(tied.log.at(-1).kind, 'tie');
  const blocked = block(tied);
  assert.equal(blocked.player.health, 35);
  assert.deepEqual(blocked.opponents[0].sequence, ['X']);
  assert.deepEqual(fight.log, []);
});

test('regaining momentum converts the prior mark and joins adjacent unspent marks', () => {
  const fight = strike(suffer(strike(start())));
  assert.deepEqual(fight.opponents[0].sequence, ['X', 'X', 'X']);
  assert.equal(fight.decision, true);
  const heavy = advanceFight(fight, 'heavy', dice(3, 3, 4));
  assert.equal(heavy.opponents[0].health, 21);
  assert.equal(heavy.opponents[0].spentThrough, 2);
  assert.equal(heavy.opponents[0].streak, 1);
  assert.deepEqual(heavy.opponents[0].sequence, ['X', 'X', 'X', 'X']);
});

test('saving a strike set adds a die per new mark and losing it starts a fresh run', () => {
  const pending = strike(strike(strike(start())));
  const charge = advanceFight(pending, 'continue');
  const extra = block(charge);
  assert.equal(extra.opponents[0].streak, 4);
  const heavy = advanceFight(extra, 'heavy', dice(1, 1, 1, 1));
  assert.equal(heavy.opponents[0].health, 26);
  assert.equal(heavy.opponents[0].streak, 0);
  assert.equal(heavy.log.at(-1).dice, 4);
  const interrupted = suffer(charge);
  assert.equal(interrupted.opponents[0].charging, false);
  assert.equal(interrupted.opponents[0].spentThrough, 2);
  assert.equal(strike(interrupted).decision, false);
});

test('an opponent uses its heavy attack immediately with the printed damage formula', () => {
  const set = suffer(suffer(start()));
  const hit = suffer(set, 4, 4);
  assert.equal(hit.player.health, 14);
  assert.equal(hit.log.at(-1).damage, 15);
  assert.equal(hit.opponents[0].streak, 1);
  const glancing = suffer(set, 4, 3);
  assert.equal(glancing.player.health, 26);
  assert.equal(glancing.opponents[0].streak, 0);
  assert.equal(glancing.opponents[0].sequence.length, 3);
});

test('alternating enemies share player health and keep separate momentum tracks', () => {
  const fight = start({alternate: true, opponents: [bandit, {...bandit, name: 'Second bandit', health: 2}]});
  const first = suffer(fight);
  assert.equal(first.active, 1);
  const second = strike(first);
  assert.equal(second.player.health, 33);
  assert.equal(second.active, 0);
  assert.deepEqual(second.opponents.map(enemy => enemy.sequence), [['/'], ['X']]);
  assert.equal(strike(second).active, 0);
});

test('opening modifiers and conditional initiative are applied once', () => {
  const armour = start({helmet: 'metal', playerWounds: 2, enemyWounds: 1,
    rules: {helmetDamage: {none: 4, metal: 1}, wounds: true, armour: 1}});
  assert.deepEqual(armour.player, {...stats, armour: 6, expertise: 6, health: 34});
  assert.equal(armour.opponents[0].expertise, 7);
  const openingRoll = [{firstStrike: 'enemy'}, {}, {}, {}, {}, {damage: 6, expertise: -1}];
  const lucky = start({rules: {openingRoll}}, dice(1));
  const attacked = roll(lucky, 3, 3);
  assert.equal(attacked.player.health, 33);
  assert.equal(attacked.opponents[0].firstStrike, null);
  assert.equal(attacked.log.find(entry => entry.kind === 'initiative').side, 'enemy');
  const hurt = start({rules: {openingRoll}}, dice(6));
  assert.equal(hurt.player.health, 29);
  assert.equal(hurt.player.expertise, 7);
  assert.equal(start({avoided: true, rules: {openingDamage: 2, avoidableDamage: true}}).player.health, 35);
});

test('special encounter objectives end combat, leaving surviving enemies and navigation alone', () => {
  const short = strike(strike(strike(start({rules: {damageGoal: 10, stopOnStrikeSet: true}}))));
  const ended = advanceFight(short, 'continue');
  assert.equal(ended.status, 'win');
  assert.equal(ended.opponents[0].health, 29);
  assert.equal(ended.log.at(-1).kind, 'objective');
  const heavy = advanceFight(short, 'heavy', dice(6, 5, 4));
  assert.equal(heavy.status, 'win');
  assert.equal(heavy.opponents[0].health, 14);
  let hitGoal = strike(block(strike(start({rules: {hitGoal: 3}}))));
  assert.equal(hitGoal.status, 'fighting');
  hitGoal = advanceFight(hitGoal, 'continue');
  assert.equal(strike(hitGoal).status, 'win');
});

test('shrine assistance can be requested once at low health and replaces health on success', () => {
  const fight = start({player: {...stats, health: 5}, rules: {assistance: true}, aligned: true});
  assert.equal(canAskForAssistance(fight), true);
  const healed = advanceFight(fight, 'ask', dice(2, 2, 2, 2, 5, 4, 5));
  assert.equal(healed.player.health, 13);
  assert.equal(canAskForAssistance(healed), false);
  const ignored = advanceFight(fight, 'ask', dice(6, 6, 1, 1));
  assert.equal(ignored.player.health, 5);
  assert.throws(() => advanceFight(ignored, 'ask'), /Invalid combat action/);
});
