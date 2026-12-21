import test from 'node:test';
import assert from 'node:assert/strict';
import {armyDamage,startOrmFight,ormAction} from '../../../public/js/battlesim/engines/orm-war/combat.js';

const chart=Array.from({length:10},(_,i)=>({minimum:45000-i*5000,damage:50-i*5}));
const actor=(name,hp,stat,power=0)=>({name,hp,stat,power});
const army=(name,hp,score,shadowCount)=>({name,hp,infantry:score,vehicles:0,shadows:0,shadowCount});
const round=(fight,dice)=>ormAction(fight,{kind:'round',expectedRevision:fight.revision,dice});

test('Orm melee uses difference in physical status and chance, with no damage on a tie',()=>{
  const fight=startOrmFight('melee',actor('You',15,4,9),actor('Enemy',12,5,8));
  const tie=round(fight,[4,3]);
  assert.equal(tie.player.hp,15);
  assert.equal(tie.opponent.hp,12);
  const hit=round(tie,[6,1]);
  assert.equal(hit.opponent.hp,8);
  assert.equal(hit.events.at(-1).damage,4);
  assert.equal(fight.round,0);
});

test('Orm firearms and vehicles include power and finish on zero endurance',()=>{
  for (const mode of ['firefight','vehicle']) {
    const fight=startOrmFight(mode,actor('You',12,5,4),actor('Enemy',6,3,2));
    const win=round(fight,[6,1]);
    assert.equal(win.status,'win');
    assert.equal(win.opponent.hp,0);
    assert.throws(()=>round(win,[1,1]),/Stale/);
  }
});

test('Orm army chart uses printed bands and first strike follows shadow count',()=>{
  assert.equal(armyDamage(army('A',20,4999,0),chart),5);
  assert.equal(armyDamage(army('A',20,5000,0),chart),10);
  assert.equal(armyDamage(army('A',20,44999,0),chart),45);
  assert.equal(armyDamage(army('A',20,45000,0),chart),50);
  const fight=startOrmFight('army',army('You',20,5000,10),army('Enemy',10,45000,9),{chart});
  const result=round(fight);
  assert.equal(result.status,'win');
  assert.equal(result.player.hp,20);
  assert.equal(result.events.length,1);
});

test('Orm army equal shadow counts use the selected first side and survivors counterstrike',()=>{
  const player=army('You',20,5000,10), enemy=army('Enemy',20,5000,10);
  const result=round(startOrmFight('army',player,enemy,{chart,tieFirst:'enemy'}));
  assert.deepEqual(result.events.map(event=>event.side),['opponent','player']);
  assert.equal(result.player.hp,10);
  assert.equal(result.opponent.hp,10);
  assert.equal(result.status,'fighting');
  assert.equal(round(result).status,'loss');
});
