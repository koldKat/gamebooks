import { loadFixtureRoster } from './roster-fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules as bg } from '../../../public/js/battlesim/books/558/definition.js';
import { rules as en } from '../../../public/js/battlesim/books/4653/definition.js';

await loadFixtureRoster(558);
await loadFixtureRoster(4653);

test('all printed contexts have identical rules in both editions', () => {
  const keys = ['manual','s6','s14','s18','s37','s38','s43','s58','s65','s74','s83','s86'];
  assert.deepEqual(bg.contexts(), keys);
  assert.deepEqual(en.contexts(), keys);
  const equipment = Object.fromEntries(en.equipmentKeys.map(key => [key, true]));
  const totals = [0,115,50,60,57,54,50,82,115,60,52,105];
  for (const [index, key] of keys.entries()) {
    if (key === 'manual') continue;
    assert.equal(bg.points(equipment, null, key), totals[index]);
    assert.equal(en.points(equipment, null, key), totals[index]);
    const b = bg.start(key,{equipment,enemyNumber:3});
    const e = en.start(key,{equipment,enemyNumber:3});
    assert.deepEqual(b.player,e.player);
    assert.deepEqual(b.enemy,e.enemy);
    assert.equal(e.enemy.points,[6,58,65,86].some(n => key === 's'+n) ? 80 : 30);
  }
});

test('fixed opponent needs no random starting score; rolls do not accumulate', () => {
  const noRoll = () => { throw new Error('unexpected roll'); };
  const f = en.start('s6',{equipment:{blood:true,sword:true,scimitar:true}},noRoll);
  assert.equal(f.player.points,75);
  assert.equal(f.enemy.points,80);
  assert.equal(f.enemyNumber,null);
  const tie = en.round(f,{number:5},noRoll);
  assert.equal(tie.outcome,'tie');
  assert.equal(tie.fight.player.endurance,9);
  const win = en.round(tie.fight,{number:6},noRoll);
  assert.equal(win.playerRating,81);
  assert.equal(win.fight.player.points,75);
  assert.equal(win.fight.enemy.endurance,7);
});

test('successive attackers carry endurance and apply the printed first-attacker bonus only once', () => {
  let fight = en.start('s83',{enemyNumber:1});
  fight.player.endurance=7;
  for (let i=0;i<5;i++) fight=en.round(fight,{number:1}).fight;
  assert.equal(fight.status,'fighting');
  assert.equal(fight.awaitingNext,true);
  assert.throws(() => en.round(fight,{number:1}),RangeError);
  fight=en.nextOpponent(JSON.parse(JSON.stringify(fight)),{number:2});
  assert.deepEqual(fight.player,{points:30,endurance:7});
  assert.deepEqual(fight.enemy,{points:20,endurance:10});
  for (let i=0;i<5;i++) fight=en.round(fight,{number:1}).fight;
  fight=en.nextOpponent(fight,{number:1});
  assert.equal(fight.player.points,30);
  for (let i=0;i<5;i++) fight=en.round(fight,{number:1}).fight;
  assert.equal(fight.status,'win');
  assert.equal(fight.player.endurance,7);
  let guards=bg.start('s37',{enemyNumber:1});
  guards.player.endurance=5;
  for (let i=0;i<5;i++) guards=bg.round(guards,{number:1}).fight;
  guards=bg.nextOpponent(guards,{number:4});
  assert.deepEqual(guards.player,{points:20,endurance:5});
});

test('custom combat without a roster selection retains editable current stats', () => {
  const f=en.start('manual',{opponents:[{displayName:'Custom',points:20,endurance:3,playerPoints:30,playerEndurance:4}]});
  assert.equal(f.player.endurance,4);
  assert.equal(en.round(f,{number:1}).fight.enemy.endurance,1);
});
