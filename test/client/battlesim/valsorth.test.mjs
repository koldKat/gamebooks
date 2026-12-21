import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startFight, resolveAction, availableActions, combatStats} from '../../../public/js/battlesim/engines/valsorth/combat.js';
import {getRosterRows} from '../../helpers/roster-db.cjs';

const enemy = {name:'Enemy',attack:2,defense:10,hp:20,damage:5};
const custom = {name:'Custom',enemies:[enemy]};
const dice = (...values) => sides => {const result=values.shift();assert.ok(result>=1&&result<=sides,`Missing or invalid d${sides}`);return result;};
const start = (player={},encounter=custom,setup={}) => startFight({hp:20,maxHp:20,...player},encounter,setup);

test('ordinary attacks use one d20, group bonuses and armour reduction', () => {
  const fight=start({str:2,dex:2,armor:'leather'}, {...custom,enemies:[enemy,enemy]});
  const next=resolveAction(fight,'attack',0,dice(1,9,20));
  assert.equal(next.enemies[0].hp,20);
  assert.equal(next.player.hp,14);
  assert.equal(next.wounds,6);
  assert.equal(next.round,1);
  assert.equal(next.log[1].bonus,3);
  assert.equal(fight.player.hp,20);
  assert.equal(resolveAction(start({str:2}), 'attack',0,dice(20,1)).enemies[0].hp,14);
});

test('opening arrows spend ammunition without enemy response; defensive and dual attacks change the correct stats', () => {
  const fight=start({bowRank:2,arrows:2,hasBow:true,dex:2},{...custom,opening:2});
  const arrow=resolveAction(fight,'arrow',0,dice(6));
  assert.equal(arrow.enemies[0].hp,16);assert.equal(arrow.opening,1);assert.equal(arrow.round,0);assert.equal(arrow.player.arrows,1);
  const defensive=start({defensive:true,shield:'heavy',dex:2});
  assert.equal(combatStats(defensive,3).attack,-1);assert.equal(combatStats(defensive,3).defense,18);
  const dual=start({str:2,dex:3,dualRank:2,dagger:true,shield:'heavy'});
  const result=resolveAction(dual,'dual',0,dice(20,20,1));
  assert.equal(result.enemies[0].hp,12);assert.equal(result.log[0].bonus,1);assert.equal(result.log[1].bonus,-1);
  assert.equal(result.log[2].defense,13);
});

test('spells use source duration, damage and available item charges', () => {
  const f=start({essence:8,magnitude:4,int:2,known:['shieldSpell','fireball','trueStrike'],missileCharges:1},{...custom,enemies:[enemy,enemy]});
  const shield=resolveAction(f,'shieldSpell',0,dice());assert.equal(shield.effects.shield,5);assert.equal(shield.round,0);assert.equal(shield.player.essence,7);
  const fire=resolveAction(shield,'fireball',0,dice(9,1,1));assert.deepEqual(fire.enemies.map(e=>e.hp),[9,9]);assert.equal(fire.effects.shield,4);assert.equal(fire.player.essence,4);
  const missile=resolveAction(fire,'missile',0,dice(10,1,1));assert.equal(missile.enemies[0].hp,4);assert.equal(missile.player.missileCharges,0);
  const trueStrike=resolveAction(missile,'trueStrike',0,dice(1,1));assert.equal(trueStrike.effects.trueStrike,true);
  const attack=resolveAction(trueStrike,'attack',0,dice(1,1,1));assert.equal(attack.effects.trueStrike,false);assert.equal(attack.enemies[0].hp,4);
});

test('recovery and equipping owned gear do not spend a combat round', () => {
  const f=start({hp:5,healingPotions:1,medicine:true,poisoned:true,ownedWeapons:['axe'],shield:'heavy'});
  const healed=resolveAction(f,'healingPotion',0,dice(12));assert.equal(healed.player.hp,15);assert.equal(healed.player.poisoned,false);assert.equal(healed.round,0);
  const equipped=resolveAction(healed,'weapon:axe',0,dice());assert.equal(equipped.player.weapon,'axe');assert.equal(equipped.player.shield,'none');assert.equal(equipped.round,0);
});

test('unarmed contests restore the original resistance and do not award an ordinary death', () => {
  const f=start({hp:4,dex:1,armor:'plate'},{...custom,loss:351,rules:{unarmed:true}});
  assert.equal(combatStats(f).defense,11);assert.equal(combatStats(f).reduction,0);
  const lost=resolveAction(f,'attack',0,dice(1,20));assert.equal(lost.status,'loss');assert.equal(lost.destination,351);assert.equal(lost.player.hp,4);
});

test('authored encounters have all 149 opponent rows and preserve continuation rules', () => {
  const rows=getRosterRows(4420), entries=rows.filter(row=>row.stats.slot===0).map(row=>row.stats.entry);
  assert.equal(rows.length,149);assert.equal(entries.length,66);
  const encounter=n=>entries.find(entry=>entry.section===n);
  assert.equal(entries.filter(entry=>entry.section===239).length,2);
  const broken=resolveAction(start({},encounter(33)),'attack',0,dice(1));assert.equal(broken.status,'interrupted');assert.equal(broken.destination,66);
  const continued=start({},encounter(66),{enemyHp:3});assert.equal(continued.enemies[0].hp,3);
  const timed=resolveAction(start({},encounter(189)),'attack',0,dice(1));assert.equal(timed.destination,59);assert.equal(timed.status,'interrupted');
  const trapped=resolveAction(start({},encounter(599)),'attack',0,dice(1,20));assert.equal(trapped.destination,57);assert.equal(trapped.status,'interrupted');
  assert.equal(start({},encounter(486),{wounds:4}).wounds,4);
  assert.equal(availableActions(start({essence:10,magnitude:5,known:['disintegrate']},encounter(361))).includes('disintegrate'),false);
});

test('English edition preserves every encounter and combat statistic', () => {
  const mechanics = rows => rows.map(({stats, attack, defense, hp, pb}) => {
    const {name, enemies, ...entry} = stats.entry;
    return {key:stats.roster.key, attack, defense, hp, pb, entry,
      enemies:enemies.map(({name: _name, ...values}) => values)};
  }).sort((a,b) => a.key.localeCompare(b.key));
  const spanish = getRosterRows(4420), english = getRosterRows(4421);
  assert.equal(english.length,149);
  assert.deepEqual(mechanics(english),mechanics(spanish));
  assert.equal(english.find(row => row.stats.entry.section === 116).stats.entry.name,'Rockeater');
  assert.ok(english.some(row => row.stats.entry.name === 'Orcs (2/2)'));
});
