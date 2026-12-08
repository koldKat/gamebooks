import test from 'node:test';
import assert from 'node:assert/strict';
import * as combat from '../../../public/js/battlesim/engines/fighting-fantasy/core.js';

const hero = changes => ({skill:8,skillInitial:12,stamina:24,staminaInitial:24,luck:6,luckInitial:12,
  gold:0,provisions:10,potion:'skill',potionUses:1,attackModifier:0,nextFightPenalty:0,items:{},...changes});
const enemy = stamina => ({name:'Opponent',skill:8,stamina});
const start = (rules = {}, changes = {}) => combat.startFight(hero(changes),
  {section:'1',label:'Encounter',enemies:[enemy(12)],...rules});
function dice(values) {
  let index=0;
  const roll=()=>{assert.ok(index<values.length,'unexpected die');return values[index++];};
  return {roll,done:()=>assert.equal(index,values.length,'unused dice')};
}
function round(fight,values) {
  const random=dice(values),next=combat.roundFight(fight,[],random.roll);random.done();return next;
}
const wound = fight => combat.resolveWound(fight);

test('two attacks remain in one round and stop when the opponent falls',()=>{
  let fight=start({attacksPerRound:2});
  fight=wound(round(fight,[1,1,6,6]));assert.equal(fight.round,1);assert.equal(fight.enemies[0].stamina,10);
  fight=wound(round(fight,[1,1,6,6]));assert.equal(fight.round,1);assert.equal(fight.enemies[0].stamina,8);
  fight=round(fight,[3,3,3,3]);assert.equal(fight.round,2);assert.equal(fight.pending,null);
  fight=wound(round(start({attacksPerRound:2,enemies:[enemy(2)]}),[1,1,6,6]));
  assert.equal(fight.status,'win');assert.deepEqual(fight.roundSequence,[]);
});

test('simultaneous enemies share one player roll and only the chosen target takes damage',()=>{
  let fight=start({simultaneous:true,enemies:[enemy(4),enemy(4)]});
  fight=wound(round(fight,[6,6,1,1]));assert.equal(fight.round,1);
  fight=round(fight,[1,1]);assert.equal(fight.pending,null);assert.equal(fight.round,1);
  assert.deepEqual(fight.enemies.map(e=>e.stamina),[2,4]);
  fight=wound(round(fight,[6,6,1,1]));assert.equal(fight.target,1);
  fight=round(fight,[6,6]);assert.equal(fight.pending,null);
  assert.equal(fight.character.stamina,24);
});

test('a simultaneous defensive comparison can wound the player after the target falls',()=>{
  let fight=start({simultaneous:true,enemies:[{...enemy(2),skill:0},{...enemy(4),skill:20}]});
  fight=wound(round(fight,[3,3,1,1]));assert.equal(fight.target,1);
  fight=wound(round(fight,[1,1]));assert.equal(fight.character.stamina,22);assert.equal(fight.round,1);
  assert.equal(fight.enemies[1].stamina,4);
});

test('a late opponent waits until the printed round and can then become the primary target',()=>{
  let fight=start({simultaneous:true,opponentEntryRounds:[1,4],enemies:[enemy(8),enemy(8)]});
  for(let n=1;n<=3;n++){
    assert.deepEqual(combat.activeFightOpponents(fight),[0]);
    assert.throws(()=>combat.selectFightTarget(fight,1));
    fight=wound(round(fight,[6,6,1,1]));
    assert.equal(fight.round,n);
    assert.equal(fight.enemies[1].stamina,8);
  }
  fight=combat.selectFightTarget(fight,1);
  fight=round(fight,[6,6,1,1]);
  assert.equal(fight.pending,null,'a defensive comparison cannot wound the first opponent');
  fight=wound(round(fight,[1,1]));
  assert.deepEqual(fight.enemies.map(value=>value.stamina),[2,6]);

  fight=start({simultaneous:true,opponentEntryRounds:[1,4],enemies:[enemy(2),enemy(8)]});
  fight=wound(round(fight,[6,6,1,1]));
  fight=round(round(fight,[]),[]);
  assert.equal(fight.status,'active');
  assert.deepEqual(combat.activeFightOpponents(fight),[1]);
  fight=wound(round(fight,[6,6,1,1]));
  assert.equal(fight.round,4);
});

test('combat deadlines distinguish victory on the last round from an earlier win',()=>{
  const encounter={enemies:[enemy(2)],win:250,roundDeadline:{round:2,destination:11,winOnFinalRound:true}};
  const lateVictory=rules=>wound(round(round(start(rules),[3,3,3,3]),[1,1,6,6]));
  let fight=lateVictory(encounter);
  assert.equal(fight.status,'win');
  assert.equal(fight.destination,250);
  fight=lateVictory({...encounter,roundDeadline:{round:2,destination:206,winOnFinalRound:false}});
  assert.equal(fight.status,'routed');
  assert.equal(fight.destination,206);
  fight=round(round(start(encounter),[3,3,3,3]),[3,3,3,3]);
  assert.equal(fight.status,'routed');
  assert.equal(fight.destination,11);
});

test('exact Stamina outcomes do not replace defeat or a different surviving value',()=>{
  const rules={stopAtPlayerStamina:{value:1,destination:159,exact:true}};
  let fight=wound(round(start(rules,{stamina:3}),[6,6,1,1]));
  assert.equal(fight.status,'routed');
  assert.equal(fight.destination,159);
  fight=wound(round(start(rules,{stamina:2}),[6,6,1,1]));
  assert.equal(fight.status,'loss');
  assert.equal(fight.destination,null);
});

test('an injury can require a second Skill check and remove Ferocity on a tie',()=>{
  const rules={incomingSkillCheck:{skillLoss:1,ferocityLoss:1}};
  const hit=()=>round(start(rules,{ferocity:4}),[6,6,1,1]);
  let fight=combat.resolveWound(hit(),false,()=>3);
  assert.equal(fight.character.ferocity,4);
  assert.equal(fight.character.skill,8);
  fight=combat.resolveWound(hit(),false,()=>4);
  assert.equal(fight.character.ferocity,3);
  assert.equal(fight.character.skill,7);
  assert.equal(fight.character.stamina,22);
});

test('an escape wound can use Luck before recording the escape route',()=>{
  const rules={escape:{damage:2,destination:214,allowLuck:true}};
  let fight=combat.escapeFight(start(rules,{stamina:2,ferocity:4}));
  assert.equal(fight.status,'active');
  assert.deepEqual(combat.pendingWoundValues(fight),{damage:2,lucky:1,unlucky:3});
  fight=combat.resolveWound(fight,true,()=>1);
  assert.equal(fight.status,'escaped');
  assert.equal(fight.destination,214);
  assert.equal(fight.character.stamina,1);
  assert.equal(fight.character.luck,5);
});

test('alternate starting dice and a printed unarmed penalty apply only when configured',()=>{
  const random=dice([5,4,5,4,3]);
  const character=combat.newCharacter({startingBonuses:{skill:0,stamina:0},
    rollStartingFerocity:true,startingWeapon:'wood',gold:0,provisions:0,noStartingPotion:true},random.roll);
  random.done();
  assert.deepEqual([character.skill,character.stamina,character.luck,character.ferocity],[5,9,10,8]);
  assert.deepEqual(character.items,{wood:true});
  const items=[{key:'wood',slot:'weapon'}];
  assert.equal(combat.attackModifier(start({unarmedModifier:-4}),items),-4);
  assert.equal(combat.attackModifier(start({unarmedModifier:-4},{items:character.items}),items),0);
});

test('highest-attack groups apply one wound and advance replacements after a defeat',()=>{
  const enemies = [enemy(2), enemy(4), enemy(4), enemy(4)];
  let fight=start({simultaneous:true, highestAttackOnly:true, activeOpponents:2, enemies});
  fight=round(fight,[6,6,1,1,2,2]);
  assert.equal(fight.pending.enemy,0);
  fight=wound(fight);
  assert.deepEqual(fight.enemies.map(e=>e.stamina),[0,4,4,4]);
  assert.equal(fight.round,1);
  assert.throws(()=>combat.selectFightTarget(fight,3));
  fight=combat.selectFightTarget(fight,2);
  fight=round(fight,[1,1,5,5,6,6]);
  assert.equal(fight.pending.direction,'incoming');
  assert.equal(fight.pending.enemy,2);
  fight=wound(fight);
  assert.equal(fight.character.stamina,22);
  assert.equal(fight.round,2);
  assert.equal(fight.pending,null);
  fight=round(fight,[1,1,6,6,6,6]);
  assert.equal(fight.pending,null);
  assert.equal(fight.character.stamina,22);
});

test('printed round hazards apply even on ties and can stop combat before either attack',()=>{
  const rules={roundHazard:{timing:'start',rollAtMost:3,damage:1}};
  let fight=round(start(rules),[3,3,3,3,3]);
  assert.equal(fight.pending,null);
  assert.equal(fight.character.stamina,23);
  assert.equal(fight.events[0].kind,'extraDamage');
  fight=round(start(rules,{stamina:1}),[1]);
  assert.equal(fight.status,'loss');
  assert.equal(fight.events.some(e=>e.kind==='attack'),false);
});

test('wound dice support conditional weapon exemptions and attached Skill loss',()=>{
  const variance={outgoing:{rollAtMost:3,damage:1,exceptWeapon:'mace'},incoming:{rollAtLeast:4,skillLoss:1}};
  let fight=wound(round(start({woundVariance:variance}),[1,1,6,6,3]));
  assert.equal(fight.enemies[0].stamina,11);
  fight=wound(round(start({woundVariance:variance,weaponProfile:{key:'mace',woundDamage:2}}),[1,1,6,6]));
  assert.equal(fight.enemies[0].stamina,10);
  fight=wound(round(start({woundVariance:variance}),[6,6,1,1,4]));
  assert.equal(fight.character.skill,7);
  assert.equal(fight.character.stamina,22);
});

test('surrender and a scripted pause preserve combat scores without awarding a win',()=>{
  let fight=wound(round(start({enemySurrendersAt:2,enemies:[enemy(4)]}),[1,1,6,6]));
  assert.equal(fight.status,'routed');
  assert.equal(fight.enemies[0].stamina,2);
  fight=round(start({stopAfterRounds:1}),[1,1,1,1]);
  assert.equal(fight.status,'routed');
  assert.equal(fight.enemies[0].stamina,12);
});

test('rapid defeat requires consecutive wounds and a tie resets the streak',()=>{
  let fight=wound(round(start({winsInARow:2}),[1,1,6,6]));
  fight=round(fight,[3,3,3,3]);
  fight=wound(round(fight,[1,1,6,6]));
  assert.equal(fight.status,'active');
  fight=wound(round(fight,[1,1,6,6]));
  assert.equal(fight.status,'win');
  assert.equal(fight.enemies[0].stamina,6);
});

test('forced first rounds need no dice and normal opposed combat resumes afterward',()=>{
  for(const direction of ['outgoing','incoming']) {
    const random=dice([]);let fight=combat.roundFight(start({firstRoundOutcome:direction}),[],random.roll);random.done();
    assert.equal(fight.pending.direction,direction);fight=wound(fight);
    assert.equal(direction==='outgoing'?fight.enemies[0].stamina:fight.character.stamina,direction==='outgoing'?10:22);
    fight=round(fight,[3,3,3,3]);assert.equal(fight.round,2);assert.equal(fight.pending,null);
  }
});

test('reduced wounds use the same Luck adjustment as the printed combat rules',()=>{
  const fight=round(start({outgoingDamage:1}),[1,1,6,6]);
  assert.deepEqual(combat.pendingWoundValues(fight),{damage:1,lucky:3,unlucky:0});
  assert.equal(wound(fight).enemies[0].stamina,11);
  assert.equal(combat.resolveWound(fight,true,()=>1).enemies[0].stamina,9);
  assert.throws(()=>combat.resolveWound({...fight,character:hero({luck:0})},true,()=>1));
});

test('first lost round ends an encounter even if Luck reduces the wound',()=>{
  let fight=round(start({loseOnLostRound:true}),[6,6,1,1]);
  fight=combat.resolveWound(fight,true,()=>1);assert.equal(fight.status,'loss');assert.equal(fight.character.stamina,23);
});

test('entry score changes are optional, capped, and do not mutate the player',()=>{
  const player=hero();const entry={section:'1',label:'Encounter',enemies:[enemy(4)],entry:{skillChange:10,stamina:2}};
  assert.equal(combat.startFight(player,entry).character.skill,12);assert.equal(player.skill,8);
  const skipped=combat.startFight(player,entry,{applyEntry:false});assert.equal(skipped.character.skill,8);assert.equal(skipped.character.stamina,24);
  assert.equal(combat.startFight(player,{...entry,entry:{skillChange:-20}}).character.skill,0);
});

test('a printed escape price is required and spent exactly once',()=>{
  const config={escape:{gold:3,damage:0,destination:'2'}};
  assert.equal(combat.canEscape(start(config,{gold:2})),false);
  const fight=combat.escapeFight(start(config,{gold:4}));
  assert.equal(fight.status,'escaped');assert.equal(fight.character.gold,1);assert.equal(fight.destination,'2');
  assert.throws(()=>combat.escapeFight(fight));
});
