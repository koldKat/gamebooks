import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveRound, startFight } from '../../../public/js/battlesim/engines/shadow-thief/core.js';

function dice(...values) {
  return sides => {
    const value = values.shift();
    assert(value >= 1 && value <= sides, 'Unexpected dice roll');
    return value;
  };
}

const player = { skill: 8, endurance: 12, fitness: 5 };
const enemy = { skill: 8, endurance: 6 };

test('mounted duels allocate damage to rider and horse and preserve the printed dismount route', () => {
  const rider = {...player, mount: {aggression: 18, endurance: 12}};
  const foe = {...enemy, skill: 10, endurance: 17, mount: {aggression: 19, endurance: 2}};
  const start = startFight(rider, [foe], {opponentDismounted:192});
  const end = resolveRound(start, 0, dice(6, 6, 1, 1, 6));
  assert.equal(end.opponents[0].endurance, 15);
  assert.equal(end.opponents[0].mount.endurance, 0);
  assert.equal(start.opponents[0].mount.endurance, 2);
  assert.equal(foe.mount.endurance, 2);
  assert.equal(end.outcome, 'dismounted');
  assert.deepEqual(end.routes, [192]);
});

test('the foot fighter uses a static attack threshold with lance bonus, then fights a dismounted rider normally', () => {
  const foe = {...enemy, mount: {aggression: 19, endurance: 1}};
  const start = startFight(player, [foe], {lanceBonus:2});
  const end = resolveRound(start, 0, dice(3, 3, 3));
  assert.equal(end.exchanges[0].playerRoll.total, 28);
  assert.equal(end.exchanges[0].enemyRoll.total, 28);
  assert.equal(end.opponents[0].mount.endurance, 0);
  assert.equal(end.outcome, null);
  assert.equal(resolveRound(end, 0, dice(6, 6, 1, 1)).opponents[0].endurance, 4);
});

test('Spearo makes a separate dagger strike against mount Aggression', () => {
  const rider = {...player, mount: {aggression: 14, endurance: 9}};
  const start = startFight(rider, [{...enemy, skill:9, endurance:11}], {mountDagger:true});
  const end = resolveRound(start, 0, dice(5, 5, 2, 2, 4, 4));
  assert.equal(end.opponents[0].endurance, 8);
  assert.equal(end.player.endurance, 12);
  assert.equal(end.player.mount.endurance, 6);
  assert.equal(end.exchanges.length, 2);
});

test('dual-wielding opponents use the highest roll and Clovis deals three on a hit', () => {
  const manfred = startFight(player, [enemy], {enemyAttackRolls:2});
  const hit = resolveRound(manfred, 0, dice(4, 4, 1, 1, 5, 6));
  assert.equal(hit.player.endurance, 10);
  assert.deepEqual(hit.exchanges[0].enemyRoll.dice, [5, 6]);
  const spearo = startFight(player, [enemy], {enemyAttackRolls:2, playerAttackRolls:2});
  const counter = resolveRound(spearo, 0, dice(1, 1, 6, 6, 1, 1, 5, 6));
  assert.equal(counter.opponents[0].endurance, 4);
  const clovis = startFight(player, [enemy], {enemyFixedDamage:3});
  assert.equal(resolveRound(clovis, 0, dice(1, 1, 6, 6)).player.endurance, 9);
});

test('Vostede fights his assigned opponent and can finish the encounter after Shadow falls', () => {
  const rules = {mode:'hero-paired', allyAssignment:0, ally:{name:'Vostede', skill:11, endurance:14},
    win:229, lossWithAlly:88};
  const initial = startFight({...player, endurance:2}, [enemy, {...enemy, endurance:2}], rules);
  const split = resolveRound(initial, 0, dice(1, 1, 6, 6, 6, 6, 1, 1));
  assert.deepEqual(split.exchanges.map(entry => [entry.fighter, entry.opponent]), [['player', 0], ['ally', 1]]);
  assert.equal(split.player.endurance, 0);
  assert.equal(split.outcome, null);
  let fight = split;
  for (let round = 0; round < 3; round++) fight = resolveRound(fight, 0, dice(6, 6, 1, 1));
  assert.equal(fight.outcome, 'lost');
  assert.deepEqual(fight.routes, [88]);
});

test('after Communion both heroes can wound the remaining boss in one round', () => {
  const rules = {mode:'one-boss', ally:{name:'Vostede', skill:11, endurance:14}};
  const fight = startFight(player, [enemy], rules);
  const round = resolveRound(fight, 0, dice(6, 6, 5, 5, 1, 1));
  assert.equal(round.opponents[0].endurance, 2);
  assert.equal(round.exchanges.length, 2);
});

test('Spearo’s opening arrow hit to the mount takes the dismounted route', () => {
  const foe = {...enemy, skill:9, mount:{aggression:14, endurance:2}};
  const rules = {archery:'spearo', arrows:1, archeryDie:4, opponentDismounted:22};
  const fight = startFight(player, [foe], rules, dice(4, 6, 6, 1, 1, 3));
  assert.equal(fight.openingNotes[0].kind, 'arrowMount');
  assert.equal(fight.openingNotes.length, 1);
  assert.equal(fight.opponents[0].endurance, 6);
  assert.deepEqual(fight.routes, [22]);
});

test('the Ebony Arrow banishes Cel’Dron only if the opposed shot beats him', () => {
  const daemon = {...enemy, name:'Cel’Dron', skill:12, endurance:17};
  const rules = {mode:'ebony-arrow', ally:{name:'Vostede', skill:11, endurance:14}};
  const success = startFight(player, [enemy, daemon], rules, dice(6, 6, 1, 1));
  assert.equal(success.rules.mode, 'paired-one');
  assert.equal(success.rules.enemyAttackRolls, 2);
  assert.equal(success.opponents[1].endurance, 0);
  const failure = startFight(player, [enemy, daemon], rules, dice(4, 4, 2, 2, 2));
  assert.equal(failure.rules.mode, 'hero-paired');
  assert.equal(failure.opponents[1].endurance, 17);
});

test('the Hunter’s Spear, Devilsbane and shield apply their own printed damage rules', () => {
  const spear = startFight(player, [enemy], {huntersSpear:true, win:42}, dice(3, 3, 4));
  assert.equal(spear.outcome, 'won');
  assert.deepEqual(spear.routes, [42]);
  const rules = {devilsbane:true, evil:true, supernatural:true, sagnorShield:true};
  let fight = startFight({...player, fortune:7}, [{...enemy, endurance:20}], rules);
  fight = resolveRound(fight, 0, dice(3, 3, 3, 3));
  assert.equal(fight.opponents[0].endurance, 16);
  fight = resolveRound(fight, 0, dice(1, 1, 6, 6, 6, 6));
  assert.equal(fight.player.endurance, 11);
  for (let i = 0; i < 3; i++) fight = resolveRound(fight, 0, dice(1, 1, 6, 6, 1, 1));
  assert.equal(fight.player.endurance, 11);
  assert.equal(fight.player.fortune, 7);
  assert.equal(resolveRound(fight, 0, dice(1, 1, 6, 6)).player.endurance, 9);
});

test('the Air Elemental gets its printed bonus versus the Golem and the hero takes over when it falls', () => {
  const golem = {...enemy, name:'Golem', skill:12, endurance:18};
  const elemental = {name:'Air Elemental', skill:11, endurance:2, effect:'air-golem'};
  const initial = startFight(player, [golem], {elemental});
  const windy = resolveRound(initial, 0, dice(6, 6, 1, 1, 4));
  assert.equal(windy.opponents[0].endurance, 15);
  assert.equal(windy.exchanges[0].fighter, 'elemental');
  const fallen = resolveRound(windy, 0, dice(1, 1, 6, 6));
  assert.equal(fallen.elemental.endurance, 0);
  const result = resolveRound(fallen, 0, dice(6, 6, 1, 1));
  assert.equal(result.exchanges[0].fighter, 'player');
  assert.equal(result.opponents[0].endurance, 13);
});

test('Bael gets two chain attacks, and a fused elemental protects and can strike only once', () => {
  const rules = {mode:'bael', elementalFortuneCost:true,
    baelElementals:[{type:'fire', skill:13, endurance:10, special:6}]};
  const fight = startFight({...player, fortune:8}, [{name:'Bael', skill:25, endurance:55}], rules);
  assert.equal(fight.player.endurance, 22);
  assert.equal(fight.player.skill, 21);
  const chained = resolveRound(fight, 0, dice(1, 1, 5, 5, 6, 6, 6, 6));
  assert.deepEqual(chained.exchanges.map(entry => entry.damage), [0, 4]);
  assert.equal(chained.player.endurance, 18);
  const choice = {power:'fire'};
  const fire = resolveRound(chained, 0, dice(6, 6, 1, 1, 1, 1, 3, 3), choice);
  assert.equal(fire.opponents[0].endurance, 47);
  assert.equal(fire.player.fortune, 7);
  assert.equal(fire.powers.fire.used, true);
  assert.equal(chained.powers.fire.used, false);
  const normal = resolveRound(fire, 0, dice(6, 6, 1, 1, 1, 1), choice);
  assert.equal(normal.opponents[0].endurance, 45);
  assert.equal(normal.player.fortune, 7);
});

test('a darksnake loyalty roll can redirect both winning attacks, and Charmer prevents it', () => {
  const rules = {mode:'hero-paired', allyAssignment:0, ally:{name:'Vostede',skill:11,endurance:14},
    darksnakes:{name:'Darksnake',skill:9,endurance:9,count:4}};
  const start = startFight({...player, name:'Shadow'}, [enemy, enemy], rules);
  const snakesWin = [6, 6, 6, 6, 2, 2, 2, 2, 1, 1, 1, 1];
  const betrayal = resolveRound(start, 0, dice(...snakesWin, 5));
  assert.equal(betrayal.snakeTarget, 'player');
  assert.equal(betrayal.roundNote.kind, 'snakeTurns');
  const turned = resolveRound(betrayal, 0, dice(...snakesWin, 1, 1, 2));
  assert.equal(turned.player.endurance, 8);
  assert(turned.exchanges.every(entry => entry.loserName === 'Shadow'));
  const protectedFight = resolveRound({...start, rules:{...rules, charmer:true}}, 0, dice(...snakesWin));
  assert.equal(protectedFight.snakeTarget, undefined);
  assert.equal(protectedFight.opponents.reduce((sum, foe) => sum + foe.endurance, 0), 8);
});

test('Strategy and Tactics respects the printed Fortune variants and Heroic Hit is once per fight', () => {
  const rules = {vostedeRole:'player', strategy:'match-cost', heroicHit:true};
  const fighter = {...player, name:'Vostede', fortune:8};
  const initial = startFight(fighter, [{...enemy, skill:11,endurance:10}], rules, dice(3,3));
  assert.equal(initial.player.skill, 11);
  assert.equal(initial.player.fortune, 7);
  const attempt = {heroicHit:true};
  const hit = resolveRound(initial, 0, dice(6,6,1,1,3,3), attempt);
  assert.equal(hit.opponents[0].endurance, 6);
  assert.equal(hit.player.fortune, 7);
  const normal = resolveRound(hit, 0, dice(6,6,1,1), attempt);
  assert.equal(normal.opponents[0].endurance, 4);
  const steady = startFight(fighter, [{...enemy,skill:11}], {...rules, strategy:'one'}, dice(3,3));
  assert.equal(steady.player.skill, 9);
  assert.equal(steady.player.fortune, 8);
});

test('a guard reinforcement rolls once and grouped guards follow the highest versus lowest rule', () => {
  const reinforcement = {section:131, name:'Clovis', skill:6, endurance:12, damage:3};
  const rules = {section:44, reinforcementAfter:1, reinforcements:{12:reinforcement}};
  const start = startFight(player, [{...enemy, name:'Otto', endurance:9}], rules);
  const first = resolveRound(start, 0, dice(3, 3, 3, 3));
  const second = resolveRound(first, 0, dice(3, 3, 3, 3, 6, 6));
  assert.equal(second.roundNote.name, 'Clovis');
  assert.equal(first.opponents.length, 1);
  const third = resolveRound(second, 0, dice(6, 6, 2, 2, 1, 1));
  assert.deepEqual(third.opponents.map(foe => foe.endurance), [9, 10]);
  const fourth = resolveRound(third, 0, dice(1, 1, 1, 1, 6, 6));
  assert.equal(fourth.player.endurance, 9);
  const met = {...rules, guardsAlreadyFought:[131]};
  const again = resolveRound({...first, rules:met}, 0, dice(3, 3, 3, 3, 6, 6));
  assert.equal(again.roundNote.kind, 'noReinforcement');
  assert.equal(again.opponents.length, 1);
});

test('group rounds wound at most one foe and stop at the printed endurance threshold', () => {
  let fight = startFight(player, [enemy, enemy], { mode: 'group', stopAt: 2, loss: 44 });
  fight = resolveRound(fight, 1, dice(6, 6, 1, 1, 1, 1));
  assert.deepEqual(fight.opponents.map(foe => foe.endurance), [6, 4]);
  assert.equal(fight.player.fitness, 4);
  fight = resolveRound({ ...fight, player: { ...fight.player, endurance: 4 } }, 0, dice(1, 1, 6, 6, 1, 1));
  assert.equal(fight.outcome, 'lost');
  assert.deepEqual(fight.routes, [44]);
});

test('the fall is applied once, and the guards lose their opening advantage after two rounds', () => {
  const rules = { openingEnduranceCost: 2, enemyOpeningSkill: 1, enemyOpeningRounds: 2 };
  let fight = startFight(player, [enemy], rules);
  assert.equal(fight.player.endurance, 10);
  for (const damage of [2, 2, 0]) {
    fight = resolveRound(fight, 0, dice(3, 3, 3, 3));
    assert.equal(fight.exchanges[0].damage, damage);
  }
  assert.equal(fight.player.endurance, 6);
});

test('Jac takes the other guard and the remaining guard can be fought together', () => {
  let fight = startFight(player, [{ ...enemy, endurance: 2 }, enemy], {
    mode: 'paired', ally: { skill: 9, endurance: 6 },
  }, dice(1));
  fight = resolveRound(fight, 0, dice(6, 6, 1, 1, 6, 6, 1, 1));
  assert.deepEqual(fight.exchanges.map(entry => [entry.fighter, entry.opponent]), [['player', 0], ['ally', 1]]);
  fight = resolveRound(fight, 1, dice(6, 6, 1, 1, 6, 6, 1, 1));
  assert.equal(fight.outcome, 'won');
  assert.deepEqual(fight.exchanges.map(entry => entry.opponent), [1, 1]);
});

test('when Jac falls, the player faces both guards from the next round', () => {
  const rules = { mode: 'paired', ally: { skill: 9, endurance: 2 } };
  let fight = startFight(player, [enemy, enemy], rules, dice(2));
  fight = resolveRound(fight, 0, dice(3, 3, 3, 3, 1, 1, 6, 6));
  assert.equal(fight.ally.endurance, 0);
  fight = resolveRound(fight, 0, dice(6, 6, 1, 1, 1, 1));
  assert.deepEqual(fight.exchanges.map(entry => [entry.fighter, entry.opponent]), [['player', 0], ['player', 1]]);
});

test('sequential opponents and the two consecutive wins condition use round boundaries', () => {
  let staged = startFight(player, [{ ...enemy, endurance: 2 }, enemy], { mode: 'sequential' });
  staged = resolveRound(staged, 1, dice(6, 6, 1, 1));
  assert.deepEqual(staged.opponents.map(foe => foe.endurance), [0, 6]);
  const rules = { streakGoal: 2, streak: 95, win: 5 };
  let fight = startFight(player, [{ ...enemy, endurance: 4 }], rules);
  fight = resolveRound(fight, 0, dice(6, 6, 1, 1));
  fight = resolveRound(fight, 0, dice(6, 6, 1, 1));
  assert.deepEqual(fight.routes, [95, 5]);
});

test('the two printed knife variants apply their respective damage', () => {
  for (const [rule, rolls, expectedDamage] of [
    ['sword-or-variable-knife', [1, 5], 5],
    ['sword-or-fixed-knife', [1], 3],
    ['sword-or-fixed-knife', [2], 2],
  ]) {
    const fight = startFight(player, [enemy], { damage: rule });
    assert.equal(resolveRound(fight, 0, dice(1, 1, 6, 6, ...rolls)).player.endurance, 12 - expectedDamage);
  }
});

test('the spirit can evade a winning attack and its own hit drains Skill', () => {
  let fight = startFight(player, [enemy], { damage: 'drain-skill', hitFailsOn: [5, 6] });
  fight = resolveRound(fight, 0, dice(6, 6, 1, 1, 5));
  assert.equal(fight.opponents[0].endurance, 6);
  assert.equal(fight.exchanges[0].missed, true);
  fight = resolveRound(fight, 0, dice(1, 1, 6, 6));
  assert.deepEqual(fight.player, { skill: 7, endurance: 10, fitness: 3 });
});

test('bats drain three Endurance on a losing player double', () => {
  const fight = startFight(player, [enemy], { damage: 'bat-drain-on-player-double' });
  assert.equal(resolveRound(fight, 0, dice(1, 1, 6, 6)).player.endurance, 9);
  assert.equal(resolveRound(fight, 0, dice(1, 2, 6, 6)).player.endurance, 10);
});

test('Hunted surprise attack takes one round and can spend Fortune to double damage', () => {
  const rules = {surpriseOpening:true, doubleSurprise:true, skill:-1, enemyStopAt:2, win:62};
  const start = startFight({...player, fortune:6}, [enemy], rules);
  const fight = resolveRound(start, 0, dice(2, 3, 1, 2));
  assert.equal(fight.round, 1);
  assert.equal(fight.player.fortune, 5);
  assert.equal(fight.roundNote.damage, 4);
  assert.deepEqual(fight.routes, [62]);
});

test('Hunted eel handles all six faces and ignores a double already resolved', () => {
  for (const [face, additional, endurance, skill, lostKnife] of [
    [1, [], 0, 8, false], [2, [5], 7, 8, false], [3, [], 12, 7, false],
    [4, [], 10, 8, false], [5, [], 12, 8, true], [6, [], 12, 8, false],
  ]) {
    const start = startFight(player, [enemy], {afterRound:'eel-doubles'});
    const fight = resolveRound(start, 0, dice(3, 3, 3, 3, face, face, ...additional));
    assert.equal(fight.player.endurance, endurance);
    assert.equal(fight.player.skill, skill);
    assert.equal(Boolean(fight.player.lostKnife), lostKnife);
    assert.deepEqual(fight.usedDoubles, [face]);
    if (face === 1) {
      assert.equal(fight.outcome, 'lost');
    } else {
      const next = resolveRound(fight, 0, dice(6, 6, 3, 3, face, face));
      assert.equal(next.player.endurance, endurance);
      assert.equal(next.player.skill, skill);
      assert.equal(next.roundNote.kind, 'repeatDouble');
    }
  }
});

test('Hunted duel resolves by two wounds and keeps the nonlethal route separate', () => {
  const rules = {firstToWounds:2, win:192, loss:23};
  const living = startFight(player, [enemy], rules);
  const first = resolveRound(living, 0, dice(1, 1, 6, 6));
  const second = resolveRound(first, 0, dice(1, 1, 6, 6));
  assert.deepEqual(second.routes, [23]);
  const lethal = startFight({...player, endurance:2}, [enemy], rules);
  assert.deepEqual(resolveRound(lethal, 0, dice(1, 1, 6, 6)).routes, []);
});

test('Hunted distinguishes a missed timing goal, a late win and an unresolved printed boundary', () => {
  const presets = {strictWinRounds:4, ambiguousRound:4, win:153, lateWin:158};
  for (const [round, routes] of [[3,[153]],[4,[153,158]],[5,[158]]]) {
    const start = startFight(player, [{...enemy, endurance:2}], presets);
    const fight = resolveRound({...start, round:round - 1}, 0, dice(6, 6, 1, 1));
    assert.equal(fight.outcome, 'won');
    assert.deepEqual(fight.routes, routes);
  }
  const start = startFight(player, [enemy], {roundLimit:7, timeout:188});
  const delayed = resolveRound({...start, round:6}, 0, dice(3, 3, 3, 3));
  assert.equal(delayed.outcome, 'timed-out');
  assert.deepEqual(delayed.routes, [188]);
});

test('Hunted rooftop fight applies Fortune before round one and preserves both simultaneous destinations', () => {
  const rules = {fortuneOpening:true, enemyStopAt:2, roundLimit:1, returnToPrevious:true, timeout:220};
  const start = startFight({...player, fortune:4}, [{...enemy, endurance:4}], rules, dice(4, 3));
  assert.equal(start.player.endurance, 10);
  assert.equal(start.player.fortune, 3);
  const fight = resolveRound(start, 0, dice(6, 6, 1, 1));
  assert.deepEqual(fight.routes, ['previous', 220]);
});
