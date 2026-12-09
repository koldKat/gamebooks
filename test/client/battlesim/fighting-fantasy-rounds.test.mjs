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

test('a Skill-based deadline distinguishes a strict limit from victory on the final round', () => {
  const setup = {enemies:[enemy(4)], attackModifier:-1, win:379};
  const winOnFinalRound = {bySkill:true, winOnFinalRound:true, destination:190};
  let fight = start({...setup, roundDeadline:winOnFinalRound}, {skill:2});
  fight = wound(round(fight, [1,1,6,6]));
  fight = wound(round(fight, [1,1,6,6]));
  assert.equal(fight.status, 'win');

  fight = start({...setup, roundDeadline:{...winOnFinalRound, roundOffset:-1, loss:true}}, {skill:2});
  fight = wound(round(fight, [1,1,6,6]));
  assert.equal(fight.status, 'loss');
});

test('reserve bats drain stamina once each while the hero fights the chosen bat', () => {
  let fight = start({enemies:[enemy(2),enemy(2),enemy(2)], bystanderDrain:1});
  for (const remaining of [22,21,21]) {
    fight = wound(round(fight, [1,1,6,6]));
    assert.equal(fight.character.stamina, remaining);
  }
  assert.equal(fight.status, 'win');
});

test('Ramatu uses the effect for the actual round, including round one and the repeatable dagger', () => {
  let fight = start({incomingEffectsByRound:[{damageDie:true},
    {skillLoss:1,luckLoss:1,damage:3},{damage:4},{damage:2,attackModifier:-1}]});
  fight = round(fight, [6,6,1,1,4]);
  assert.equal(fight.character.stamina, 20);
  fight = round(fight, [6,6,1,1]);
  assert.equal(fight.character.stamina, 17);
  assert.equal(fight.character.skill, 7);
  assert.equal(fight.character.skillInitial, 12);
  assert.equal(fight.character.luck, 5);
  fight = round(fight, [6,6,1,1]);
  assert.equal(fight.character.stamina, 13);
  fight = round(fight, [6,6,1,1]);
  assert.equal(fight.character.stamina, 11);
  assert.equal(fight.config.attackModifier, -1);
});

test('cold builds over pairs of rounds and the bat increases its second consecutive wound', () => {
  let fight = start({attackModifier:-1, recurringAttackModifier:{every:2,modifier:-1},
    incomingDamageOnStreak:{count:2,damage:3}});
  const attacks = [];
  for (let i=0; i<3; i++) {
    fight = round(fight, [6,6,1,1]);
    attacks.push(fight.events.find(event=>event.kind==='attack').playerAttack);
    assert.equal(fight.pending.damage, i===1 ? 3 : 2);
    fight = wound(fight);
  }
  assert.deepEqual(attacks, [9,9,8]);
});

test('opening damage and Skill loss use the same natural six', () => {
  for (const face of [5,6]) {
    const random = dice([face]);
    const fight = combat.startFight(hero(), {section:'339', label:'Cook', enemies:[enemy(10)],
      entry:{dice:1,stamina:1,skillLossOnSix:1}}, {}, random.roll);
    random.done();
    assert.equal(fight.character.stamina, 23 - face);
    assert.equal(fight.character.skill, face === 6 ? 7 : 8);
  }
});

test('an even-face hazard and damage on rolling doubles use separate dice', () => {
  const encounter = {roundHazard:{timing:'end',evenOnly:true,damage:1}};
  let fight = round(start(encounter), [3,3,3,3,3]);
  fight = round(fight, [3,3,3,3,4]);
  assert.equal(fight.character.stamina, 23);
  fight = round(start({playerDoubleRoute:{destination:300,damageDie:true}}), [5,5,4,4,3]);
  assert.equal(fight.character.stamina, 21);
  assert.equal(fight.status, 'routed');
  assert.equal(fight.destination, 300);
});

test('a watched duel shows the winning monster without counting it as a hero victory or defeat', () => {
  const encounter = {enemies:[{name:'Lizard',skill:7,stamina:2}],
    duel:{name:'Ape',allySkill:8,allyStamina:2,startAtPrintedStamina:true,observerDestination:205}};
  for (const [rolls, winner] of [[[1,1,6,6],'Ape'],[[6,6,1,1],'Lizard']]) {
    const fight = round(start(encounter), rolls);
    assert.equal(fight.status, 'routed');
    assert.equal(fight.destination, 205);
    assert.equal(fight.character.stamina, 24);
    assert.equal(fight.enemies[0].stamina ? 'Lizard' : 'Ape', winner);
  }
});

test('a special wound can be avoided with Luck and tracks only damage actually taken', () => {
  const encounter = {incomingRoundEffects:[...Array(5).fill({wound:2}),
    {rolledWound:true, avoidWithLuck:true, trackWound:true}]};
  let fight = round(start(encounter), [6,6,1,1,6,5]);
  fight = combat.resolveWound(fight,true,dice([1,1]).roll);
  assert.equal(fight.trackedWoundDamage, 0);
  assert.equal(fight.character.stamina, 24);
  fight = round(fight, [6,6,1,1,2]);
  fight = wound(fight);
  assert.equal(fight.trackedWoundDamage, 0);
  fight = round(fight, [6,6,1,1,6,4]);
  fight = combat.resolveWound(fight,true,dice([6,6]).roll);
  assert.equal(fight.trackedWoundDamage, 4);
  assert.equal(fight.character.stamina, 18);
});

test('a sting interlude replaces the ordinary wound and preserves the current fight', () => {
  const encounter = {incomingRoundEffects:[...Array(5).fill({wound:2}),{interlude:380,damage:6}]};
  const fight = round(start(encounter), [6,6,1,1,6]);
  assert.equal(fight.pending, null);
  assert.equal(fight.status, 'active');
  assert.equal(fight.character.stamina, 18);
  assert.ok(fight.events.some(event=>event.kind==='combatInterlude'&&event.destination===380));
});

test('the octopus hold starts on its second hit and tightens until the hero wins a round', () => {
  let fight = start({hitResponses:[{holdAfter:2,holdInitialDamage:1,holdDamageStep:1,holdInterlude:46}]});
  fight = wound(round(fight, [6,6,1,1]));
  assert.equal(fight.character.stamina, 22);
  fight = wound(round(fight, [6,6,1,1]));
  assert.equal(fight.character.stamina, 19);
  assert.ok(fight.events.some(event=>event.kind==='combatInterlude'&&event.destination===46));
  fight = round(fight, [3,3,3,3]);
  assert.equal(fight.character.stamina, 17);
  fight = wound(round(fight, [6,6,1,1]));
  assert.equal(fight.character.stamina, 12);
  fight = wound(round(fight, [1,1,6,6]));
  assert.equal(fight.character.stamina, 12);
  assert.equal(fight.opponentHitStates[0].holdDamage, undefined);
});

test('antidote is optional for each snake wound and spends exactly one dose before Luck', () => {
  const encounter = {incomingDamage:4, antidoteWoundDamage:2};
  let fight = round(start(encounter, {antidoteDoses:3}), [6,6,1,1]);
  fight = wound(fight);
  assert.equal(fight.character.stamina, 20);
  assert.equal(fight.character.antidoteDoses, 3);
  fight = round(fight, [6,6,1,1]);
  assert.equal(combat.canUseAntidote(fight), true);
  fight = combat.useAntidote(fight);
  assert.equal(combat.canUseAntidote(fight), false);
  assert.throws(()=>combat.useAntidote(fight), /No wound can be treated/);
  fight = combat.resolveWound(fight,true,dice([1,1]).roll);
  assert.equal(fight.character.stamina, 19);
  assert.equal(fight.character.antidoteDoses, 2);
});

test('the first winning round on the deck lets the hero stand up without wounding', () => {
  const encounter = {firstRoundWinDefends:true, winsInARow:2, survivalOutcome:'routed', win:271};
  let fight = round(start(encounter), [1,1,6,6]);
  assert.equal(fight.pending, null);
  assert.equal(fight.enemies[0].stamina, 12);
  assert.equal(fight.consecutiveWins, 1);
  fight = wound(round(fight, [1,1,6,6]));
  assert.equal(fight.status, 'routed');
  assert.equal(fight.destination, 271);
  fight = wound(round(start(encounter), [6,6,1,1]));
  assert.equal(fight.character.stamina, 22);
  fight = round(fight, [1,1,6,6]);
  assert.equal(fight.pending.direction, 'outgoing');
});

test('the third zombie shoots on alternate rounds and enters melee only after the pair', () => {
  const encounter = {simultaneous:true, opponentWaveSize:2, independentPlayerAttacks:true,
    enemies:[enemy(4),enemy(2),enemy(4)], reserveAttack:{index:2,every:2,damage:2}};
  let fight = wound(round(start(encounter), [1,1,4,4]));
  fight = round(fight, [3,3,3,3]);
  assert.equal(fight.character.stamina, 24);
  fight = wound(round(fight, [1,1,4,4]));
  fight = round(fight, [3,3,3,3,6,6]);
  assert.equal(fight.character.stamina, 22);
  fight = wound(round(fight, [1,1,6,6]));
  assert.deepEqual(combat.activeFightOpponents(fight), [2]);
  fight = wound(round(fight, [1,1,6,6]));
  assert.equal(fight.character.stamina, 22);
  assert.equal(fight.enemies[2].stamina, 2);
});

test('only the designated member of a group triggers the special sting', () => {
  const encounter = {simultaneous:true, independentPlayerAttacks:true, enemies:[enemy(8),enemy(8)],
    opponentIncomingRoundEffects:[[...Array(5).fill({wound:2}),{interlude:112,damage:6}]]};
  let fight = round(start(encounter), [6,6,1,1,6]);
  assert.equal(fight.character.stamina, 18);
  assert.equal(fight.pending, null);
  fight = round(fight, [6,6,1,1]);
  assert.equal(fight.pending.damage, 2);
  fight = wound(fight);
  assert.equal(fight.character.stamina, 16);
});

test('the chameleon interlude requires both the selected threshold and an enemy win', () => {
  const encounter = {enemies:[{...enemy(9),skill:9}], enemyAttackEffect:{
    winningInterlude:{minimum:21,destination:133,damage:4,skillLoss:1},
  }};
  let fight = round(start(encounter), [6,5,1,1]);
  assert.equal(fight.pending.damage, 2);
  fight = round(start(encounter), [6,6,1,1]);
  assert.equal(fight.pending, null);
  assert.equal(fight.character.stamina, 20);
  assert.equal(fight.character.skill, 7);
  assert.ok(fight.events.some(event=>event.kind==='combatInterlude'&&event.destination===133));
  fight = round(start(encounter, {skill:12}), [6,6,6,6]);
  assert.equal(fight.pending.direction, 'outgoing');
  assert.equal(fight.character.stamina, 24);
});

test('the Doctor waits until both simultaneously active Imps are defeated', () => {
  let fight = start({simultaneous:true, highestAttackOnly:true, anyHigherEnemyWins:true,
    opponentWaveSize:2, enemies:[enemy(2), enemy(2), enemy(2)]});
  assert.deepEqual(combat.activeFightOpponents(fight), [0,1]);
  fight = wound(round(fight, [6,6,1,1,1,1]));
  assert.deepEqual(combat.activeFightOpponents(fight), [1]);
  fight = wound(round(fight, [6,6,1,1]));
  assert.deepEqual(combat.activeFightOpponents(fight), [2]);
  fight = wound(round(fight, [6,6,1,1]));
  assert.equal(fight.status, 'win');
});

test('the Vampyre bite interrupts the roll, bleeds on subsequent rounds and is lethal when repeated', () => {
  const rules = {enemies:[{...enemy(8),skill:9}], enemyAttackEffect:{
    bleedOnExact:{score:21,destination:'95',damage:1,marksItem:'latentVampirism'},
  }};
  let fight = round(start(rules), [6,6]);
  assert.equal(fight.pending, null);
  assert.equal(fight.character.items.latentVampirism, true);
  assert.equal(fight.character.stamina, 24);
  assert.equal(fight.events[0].destination, '95');
  fight = wound(round(fight, [1,1,6,6]));
  assert.equal(fight.character.stamina, 23);
  assert.equal(round(fight, [6,6]).status, 'loss');
  assert.equal(round(start(rules, {items:{latentVampirism:true}}), [6,6]).status, 'loss');
});

test('the Demonling acid blinds for the next two rounds only', () => {
  let fight = start({incomingDamageByDie:[3,2,2,2,2,4],
    incomingAttackPenaltyByDie:[null,null,null,null,null,{rounds:2,modifier:-2}]});
  fight = wound(round(fight, [6,6,1,1,6]));
  assert.equal(fight.character.stamina, 20);
  for (const expected of [18,18,20]) {
    fight = round(fight, [1,1,6,6]);
    assert.equal(fight.events.find(event => event.kind === 'attack').playerAttack, expected);
    fight = wound(fight);
  }
});

test('Heydrich attack strength 23 kills on a successful hit only', () => {
  const rules = {enemies:[{...enemy(8),skill:11}], enemyAttackEffect:{lethalOnExact:23,lethalOnlyOnHit:true}};
  assert.equal(round(start(rules), [6,6,1,1]).status, 'loss');
  assert.equal(round(start(rules, {skill:11}), [6,6,6,6]).status, 'active');
  assert.equal(round(start(rules, {skill:12}), [6,6,6,6]).pending.direction, 'outgoing');
});

test('the final Count loses attack strength in his biting phase and gives four rounds to stop bleeding', () => {
  const rules = {fangPhase:{threshold:10,attackModifier:-2,damageOnFive:4,bleedingRounds:4},
    enemies:[{...enemy(10),skill:15}], stopAtEnemyStamina:4, win:'9', defeatDestination:'382'};
  const bite = [4,4,4,4,6], winning = [1,1,6,6];
  let fight = round(start(rules), bite);
  assert.equal(fight.events.find(event => event.kind === 'attack').enemyAttack, 21);
  assert.equal(fight.bleedingDeadlineRound, 5);
  fight = wound(fight);
  for (let i=0; i<4; i++) fight = wound(round(fight, bite));
  assert.equal(fight.round, 5);
  assert.equal(fight.status, 'loss');
  fight = wound(round(start(rules), bite));
  for (let i=0; i<3; i++) fight = wound(round(fight, winning));
  assert.equal(fight.destination, '9');
  fight = wound(round(start({...rules,outgoingDamage:6}), bite));
  for (let i=0; i<3; i++) fight = round(fight, [1,1,3,4]);
  fight = wound(round(fight, winning));
  assert.equal(fight.round, 5);
  assert.equal(fight.destination, '9');
  fight = round(start({...rules,enemies:[enemy(5)],outgoingDamage:6}), winning);
  assert.equal(wound(fight).destination, '382');
});

test('the Count’s shock check and the Death Imp poison use post-wound Stamina', () => {
  let fight = start({incomingDamageByDie:[3,3,3,3,3,6],incomingShockRoll:6}, {stamina:13});
  fight = combat.resolveWound(round(fight, [6,6,1,1,6]), false, dice([4,4]).roll);
  assert.equal(fight.status, 'loss');
  fight = start({winPoison:{damageBonus:1},enemies:[enemy(2)]}, {stamina:16});
  fight = wound(round(fight, [6,6,1,1]));
  fight = combat.resolveWound(round(fight, [1,1,6,6]), false, dice([4,5,5,2]).roll);
  assert.equal(fight.status, 'win');
  assert.equal(fight.character.stamina, 11);
});

test('the Corpse Golem’s forced wound and the player’s winning blow both land', () => {
  const rules = {enemies:[{...enemy(2),skill:10}],
    forcedEnemyHit:{minimum:20}, enemyAttackWound:{exact:22,damage:4}};
  let fight = round(start(rules, {skill:12}), [6,6,6,6]);
  fight = wound(fight);
  assert.equal(fight.enemies[0].stamina, 0);
  assert.equal(fight.pending.damage, 4);
  fight = wound(fight);
  assert.equal(fight.character.stamina, 20);
  assert.equal(fight.status, 'win');
  fight = round(start(rules, {skill:12}), [5,5,6,6]);
  assert.equal(wound(fight).pending.damage, 2);
});

test('the second living spider webs once and failed Luck reduces attack strength', () => {
  let fight = start({enemies:[enemy(2),enemy(2)],simultaneous:true,highestAttackOnly:true,
    firstDefeatLuckPenalty:-1});
  fight = combat.resolveWound(round(fight, [6,6,1,1,1,1]), false, dice([6,6]).roll);
  assert.equal(fight.character.luck, 5);
  assert.equal(combat.attackModifier(fight, []), -1);
  fight = combat.resolveWound(round(fight, [6,6,1,1]), false, dice([]).roll);
  assert.equal(fight.status, 'win');
});

test('Ghoul paralysis and the Megaghoul’s weapon poison use separate protections', () => {
  const rules = {incomingWoundLimit:{count:4,unlessItem:'ghoulAntidote'},loss:'84',
    incomingDamageByDie:[2,3,3,3,3,3],incomingPoisonByDie:[0,0,0,0,1,1],
    poisonProtectionItem:'antivenom'};
  for (const [items, firstStamina, outcome] of [
    [{},20,'loss'], [{antivenom:true},21,'loss'], [{ghoulAntidote:true},20,'active'],
  ]) {
    let fight = wound(round(start(rules, {items}), [6,6,1,1,6]));
    assert.equal(fight.character.stamina, firstStamina);
    for (let i=0; i<3; i++) fight = wound(round(fight, [6,6,1,1,6]));
    assert.equal(fight.status, outcome);
    if (outcome === 'loss') assert.equal(fight.destination, '84');
  }
});

test('either of the simultaneous thugs can surrender after the other dies', () => {
  const rules = {enemies:[enemy(3),enemy(2)],simultaneous:true,highestAttackOnly:true,
    surrenderOpponent:'survivor',enemySurrendersAt:3,enemySurrenderDestination:'240'};
  let fight = combat.selectFightTarget(start(rules), 1);
  fight = wound(round(fight, [6,6,1,1,1,1]));
  assert.equal(fight.status, 'routed');
  assert.equal(fight.destination, '240');
});

test('Shevala’s continuation adds the potion to entered current Stamina once', () => {
  const entry = {enemies:[{...enemy(0),stamina:null}],entryEnemyStaminaGain:6};
  assert.throws(() => combat.startFight(hero(), entry), RangeError);
  let fight = combat.startFight(hero(), entry, {opponents:[enemy(3)]});
  assert.equal(fight.enemies[0].stamina, 9);
  fight = wound(round(fight, [1,1,6,6]));
  assert.equal(fight.enemies[0].stamina, 7);
  fight = combat.startFight(hero(), entry, {applyEntry:false,opponents:[enemy(9)]});
  assert.equal(fight.enemies[0].stamina, 9);
});

test('Endrell’s ambush and the Ghoul pack Faith check are optional entry effects', () => {
  const ambush = {enemies:[{...enemy(11),skill:9}],entryCheck:{
    stat:'skill',pass:{enemyDamage:2,restoreLuck:1},
  }};
  let fight = combat.startFight(hero(), ambush, {}, dice([4,4]).roll);
  assert.equal(fight.enemies[0].stamina, 9);
  assert.equal(fight.character.luck, 7);
  fight = combat.startFight(hero(), ambush, {applyEntry:false}, dice([]).roll);
  assert.equal(fight.enemies[0].stamina, 11);
  assert.equal(fight.character.luck, 6);

  const faith = {enemies:[enemy(12)],entryCheck:{stat:'faith',dice:1,modifier:3,pass:{enemySkill:-1,enemyDamage:3}}};
  fight = combat.startFight(hero({faith:7}), faith, {}, dice([4]).roll);
  assert.deepEqual([fight.enemies[0].skill, fight.enemies[0].stamina], [7,9]);
  fight = combat.startFight(hero({faith:7}), faith, {}, dice([5]).roll);
  assert.deepEqual([fight.enemies[0].skill, fight.enemies[0].stamina], [8,12]);
});

test('the werewolf checks against the Stamina entered for the second fight', () => {
  const rule = {win:'242', winByStaminaFraction:{fraction:.5,destination:'183'},enemies:[enemy(2)]};
  let fight = start(rule, {stamina:8});
  for (let i=0; i<2; i++) fight = wound(round(fight, [6,6,1,1]));
  assert.equal(wound(round(fight, [1,1,6,6])).destination, '183');
  fight = wound(round(start(rule, {stamina:8}), [6,6,1,1]));
  assert.equal(wound(round(fight, [1,1,6,6])).destination, '242');
});

test('the final Count’s entry uses Blood Points, faith, and only the selected documents', () => {
  const rule = {enemies:[{...enemy(30),skill:15}],bloodStaminaDivisor:5,
    entryWeaponFaith:{weapon:'imperator',minimum:8,higher:10,penalty:1,higherPenalty:2},
    entryLuckItems:['history','codex','letters']};
  const items = [{key:'imperator',slot:'weapon',magical:true}];
  const character = hero({bloodPoints:21,faith:10,items:{imperator:true,history:true,letters:true}});
  const fight = combat.startFight(character, rule, {items,combatRules:{}});
  assert.deepEqual([fight.enemies[0].skill,fight.enemies[0].stamina,fight.character.luck], [13,25,8]);
  const applied = combat.startFight(character, rule, {items,combatRules:{},applyEntry:false});
  assert.deepEqual([applied.enemies[0].skill,applied.enemies[0].stamina,applied.character.luck], [15,30,6]);
  const negative = combat.startFight({...character,bloodPoints:-6}, rule, {items,combatRules:{}});
  assert.equal(negative.enemies[0].stamina, 31);
});

test('Revenge of the Vampire Faith starts at a die plus three', () => {
  const character = combat.newCharacter({provisions:12,gold:0,extraStats:{bloodPoints:10},
    startingFaithBonus:3}, dice([1,1,1,1,6]).roll);
  assert.equal(character.faith, 9);
  assert.equal(character.bloodPoints, 10);
});

test('Sandar’s three-round amulet window starts with the first attempt', () => {
  const rule = {alternateAttack:{modifier:-2,destination:'348',attemptRounds:3,onTimeout:'23'}};
  let fight = start(rule);
  fight = round(fight, [1,1,1,1]);
  const attempt = (previous, values) => combat.roundFight(previous, [], dice(values).roll, {alternateAttack:true});
  fight = attempt(fight, [1,1,2,2]);
  assert.equal(fight.round, 2);
  assert.equal(fight.alternateAttackDeadline, 4);
  fight = round(fight, [1,1,1,1]);
  fight = wound(attempt(fight, [6,6,1,1]));
  assert.equal(fight.destination, '23');
  assert.equal(fight.status, 'routed');
  assert.equal(attempt(start(rule), [1,1,6,6]).destination, '348');
});

test('a casting opponent deals the spell and never shields the other dagger hit', () => {
  const rule = {enemies:[enemy(10),enemy(10)], simultaneous:true,highestAttackOnly:true,anyHigherEnemyWins:true,
    opponentNonWoundingRounds:[0,2],roundHazard:{timing:'start',damage:4,whileOpponentAlive:1,lastRound:2}};
  let fight = round(start(rule), [1,1,4,4,6,6]);
  assert.equal(fight.character.stamina, 20);
  assert.equal(fight.pending.enemy, 0);
  fight = wound(fight);
  fight = round(fight, [3,3,1,1,6,6]);
  assert.equal(fight.character.stamina, 14);
  assert.equal(fight.pending, null);
  fight = round(fight, [3,3,1,1,6,6]);
  assert.equal(fight.pending.enemy, 1);
});

test('repeatable opening arrows, thrown acid, and Blackfire share a four-action limit', () => {
  const action = (fight, key, values=[]) => combat.useOpeningAction(fight, key, dice(values).roll);
  const rule = {openingActionLimit:4,openingActions:[
    {key:'arrow',stock:'arrows',group:'arrow',repeatable:true,damage:2,skillCheck:true,item:'longbow'},
    {key:'acid',group:'acid',damage:4,skillCheck:true,item:'acid',consumeItem:true},
    {key:'blackfire',group:'blackfire',defeatTarget:true,bypassOnDefeat:true,item:'blackfire',consumeItem:true},
  ]};
  let fight = start(rule, {arrows:5,items:{longbow:true,acid:true,blackfire:true}});
  fight = action(fight,'arrow',[6,6]);
  fight = action(fight,'arrow',[1,1]);
  fight = action(fight,'acid',[6,6]);
  assert.equal(fight.enemies[0].stamina,10);
  assert.equal(fight.character.arrows,3);
  assert.equal(fight.character.items.acid,false);
  const killed = action(fight,'blackfire');
  assert.equal(killed.status,'bypassed');
  assert.equal(killed.events.find(event=>event.kind==='openingActionsRemaining').n,0);
  assert.equal(killed.character.items.blackfire,false);
  fight = action(fight,'arrow',[1,1]);
  assert.deepEqual(combat.availableOpeningActions(fight), []);
});

test('simultaneous opponents inflict one wound even when both beat the player', () => {
  const rules = {simultaneous:true, highestAttackOnly:true, anyHigherEnemyWins:true,
    enemies:[enemy(7), enemy(7)]};
  let fight = round(start(rules), [1,1,6,6,6,6]);
  fight = wound(fight);
  assert.equal(fight.character.stamina, 22);
  assert.deepEqual(fight.enemies.map(opponent => opponent.stamina), [7,7]);
  fight = combat.selectFightTarget(fight, 1);
  fight = round(fight, [6,5,6,5,1,1]);
  assert.equal(fight.pending, null, 'a tie against one opponent blocks an outgoing wound');
  fight = wound(round(fight, [6,6,1,1,1,1]));
  assert.deepEqual(fight.enemies.map(opponent => opponent.stamina), [7,5]);
});

test('the ally loses stamina every round and cannot be saved on the round he reaches zero', () => {
  const rules = {roundAllyDrain:{name:'Harquar',damage:1,destination:'392'},
    noCounterattack:true, enemies:[enemy(2)], win:'254'};
  const loseRound = [6,6,1,1], winRound = [1,1,6,6];
  let fight = start(rules, {allyStamina:2});
  fight = round(fight, loseRound);
  assert.equal(fight.character.allyStamina, 1);
  assert.equal(fight.character.stamina, 24);
  assert.equal(wound(round(fight, winRound)).destination, '392');
  fight = wound(round(start(rules, {allyStamina:2}), winRound));
  assert.equal(fight.status, 'win');
  assert.equal(fight.destination, '254');
});

test('a regenerating enemy only recovers while alive and still causes the automatic wound', () => {
  const rules = {enemyRoundRecovery:1, noCounterattack:true,
    roundHazard:{timing:'end',damage:1}, enemies:[enemy(2)]};
  let fight = round(start(rules), [6,6,1,1]);
  assert.equal(fight.character.stamina, 23);
  assert.equal(fight.enemies[0].stamina, 3);
  fight = wound(round(fight, [1,1,6,6]));
  assert.equal(fight.enemies[0].stamina, 2);
  fight = wound(round(fight, [1,1,6,6]));
  assert.equal(fight.enemies[0].stamina, 0);
  assert.equal(fight.status, 'win');
  assert.equal(fight.character.stamina, 21);
});

test('the glassblower parries for three rounds before its automatic choke', () => {
  const rules = {defenceOnlyRounds:3, openingIncomingDamage:[4,4,4], noCounterattackAfter:3,
    roundHazard:{timing:'end',firstRound:4,damage:1}};
  let fight = start(rules);
  fight = round(fight, [1,1,6,6]);
  assert.equal(fight.enemies[0].stamina, 12);
  assert.equal(fight.pending, null);
  fight = wound(round(fight, [6,6,1,1]));
  assert.equal(fight.character.stamina, 20);
  fight = round(fight, [1,1,6,6]);
  fight = round(fight, [6,6,1,1]);
  assert.equal(fight.pending, null);
  assert.equal(fight.character.stamina, 19);
});

test('only the final Ruffian surrenders while still alive', () => {
  const rules = {enemies:[enemy(5),enemy(5)], surrenderOpponent:1,
    enemySurrendersAt:3, enemySurrenderDestination:'240'};
  const winRound = [1,1,6,6];
  let fight = wound(round(start(rules), winRound));
  assert.equal(fight.enemies[0].stamina, 3);
  assert.equal(fight.status, 'active');
  fight = wound(round(fight, winRound));
  fight = wound(round(fight, winRound));
  assert.equal(fight.target, 1);
  fight = wound(round(fight, winRound));
  assert.equal(fight.status, 'routed');
  assert.equal(fight.destination, '240');
});

test('a brawl can stop after two defeats even with an opponent left standing', () => {
  let fight = start({defeatsRequired:2,enemies:[enemy(2),enemy(2),enemy(2)],win:'293'});
  const attack = [1,2,5,6];
  fight = wound(round(fight, attack));
  assert.equal(fight.status, 'active');
  fight = wound(round(fight, attack));
  assert.equal(fight.status, 'win');
  assert.equal(fight.destination, '293');
  assert.equal(fight.enemies[2].stamina, 2);
});

test('a nonlethal brawl subdues an opponent after the printed number of hits', () => {
  let fight = start({targetHitsToDefeat:2,outgoingDamage:1,enemies:[enemy(7)]});
  const attack = [1,2,5,6];
  fight = wound(round(fight, attack));
  assert.equal(fight.enemies[0].stamina, 6);
  fight = wound(round(fight, attack));
  assert.equal(fight.status, 'win');
});

test('a two-headed opponent rolls twice against one player attack and has one stamina pool', () => {
  let fight = start({attacksPerRound:2,sharedPlayerAttack:true,oneWoundingAttack:true,
    winStaminaCostOnHit:{damage:2,item:'disease',withItem:4},enemies:[enemy(3)],win:'110'}, {items:{disease:true}});
  fight = wound(round(fight, [5,5,1,1]));
  assert.equal(fight.enemies[0].stamina, 1);
  assert.equal(fight.round, 1);
  fight = wound(round(fight, [6,6]));
  assert.equal(fight.round, 1);
  assert.equal(fight.character.stamina, 22);
  fight = wound(round(fight, [5,5,1,1]));
  assert.equal(fight.status, 'win');
  assert.equal(fight.character.stamina, 18);
  assert.equal(fight.destination, '110');
});

test('a failed skill check can lose the round before either side rolls its attack', () => {
  let fight = start({roundSkillCheck:true});
  fight = round(fight, [6,6]);
  assert.equal(fight.pending.direction, 'incoming');
  assert.equal(fight.round, 1);
  assert.equal(wound(fight).character.stamina, 22);
});

test('armoured opponents can break weapons and deal extra damage on consecutive losses', () => {
  let fight = start({incomingDamage:3,outgoingDamageModifier:-1,playerDoubleAttackPenalty:-3,
    consecutiveIncomingDamage:{count:2}});
  fight = wound(round(fight, [6,6,1,1]));
  assert.equal(fight.playerWeaponBroken, true);
  assert.equal(fight.config.attackModifier, -3);
  const random = dice([4]);
  fight = combat.resolveWound(round(fight, [6,6,1,2]), false, random.roll);
  random.done();
  assert.equal(fight.character.stamina, 14);
  fight = wound(round(fight, [1,2,6,5]));
  assert.equal(fight.enemies[0].stamina, 11);
});

test('a victory die selects the printed next section without changing the combat outcome', () => {
  let fight = start({enemies:[enemy(2)],winRoll:{rollAtMost:2,passed:'347',failed:'50'}});
  const random = dice([2]);
  fight = combat.resolveWound(round(fight, [1,2,5,6]), false, random.roll);
  random.done();
  assert.equal(fight.status, 'win');
  assert.equal(fight.destination, '347');
});

test('an honour-draining hit can end a fight while the player still has stamina', () => {
  let fight = start({incomingDamage:3,incomingHonourCost:1}, {honour:1});
  fight = wound(round(fight, [6,6,1,2]));
  assert.equal(fight.character.honour, 0);
  assert.equal(fight.character.stamina, 21);
  assert.equal(fight.status, 'loss');
  assert.ok(fight.events.some(event => event.kind === 'honourLoss' && event.n === 1));
});

test('a spectre survives successful attacks and the player escapes after two wins', () => {
  let fight = start({unwoundable:true, winsInARow:2, surviveRounds:4, survivalOutcome:'escaped', win:'48'});
  const attack = [1,2,5,6];
  fight = round(fight, attack);
  assert.equal(fight.status, 'active');
  assert.equal(fight.pending, null);
  fight = round(fight, attack);
  assert.equal(fight.status, 'escaped');
  assert.equal(fight.destination, '48');
});

test('a random group can add one opponent or be fully dispersed at entry', () => {
  const enemies = Array.from({length:12}, () => enemy(12));
  const hounds = combat.startFight(hero(), {enemies,randomOpponentCount:true,randomOpponentCountBonus:1}, {}, () => 6);
  assert.equal(hounds.enemies.length, 7);
  const prayer = {item:'holyStrike',withItem:1,byDie:[6,7,8,9,10,11],canRemoveAll:true};
  const fight = combat.startFight(hero({items:{holyStrike:true}}),
    {enemies,openingOpponentRemoval:prayer,win:'138'}, {}, () => 6);
  assert.equal(fight.status, 'bypassed');
  assert.equal(fight.enemies.length, 0);
  assert.equal(fight.destination, '138');
});

test('opening tools share one opportunity per opponent and never fire during an ordinary round', () => {
  const openingActions = [
    {key:'crossbow',item:'crossbow',stock:'bolts',trainedItem:'aim',damage:2},
    {key:'blessing',item:'holyStrike',enemySkillLoss:1,damage:2},
  ];
  let fight = start({enemies:[enemy(4),enemy(7)],openingActions,openingActionsPerOpponent:true},
    {bolts:3,items:{crossbow:true,holyStrike:true,aim:true}});
  const random = dice([2,3]);
  fight = combat.useOpeningAction(fight,'crossbow',random.roll);
  random.done();
  assert.equal(fight.character.bolts, 2);
  assert.deepEqual(combat.availableOpeningActions(fight), []);
  fight = wound(round(fight, [1,2,5,6]));
  assert.equal(fight.target, 1);
  assert.equal(combat.availableOpeningActions(fight).length, 2);
  fight = round(fight, [6,6,1,2]);
  assert.deepEqual(combat.availableOpeningActions(fight), []);
  assert.deepEqual(combat.availableOpeningActions(wound(fight)), []);
});

test('a qualifying lance user can dismount a rival before their second loss', () => {
  let fight = start({joust:{ride:'ride',lance:'lance',lanceSkill:'lanceSkill'}}, {items:{ride:true,lance:true,lanceSkill:true}});
  fight = wound(round(fight, [1,2,5,6]));
  fight = wound(round(fight, [6,6,1,2]));
  fight = wound(round(fight, [1,2,5,6]));
  assert.equal(fight.joustDecided, true);
  assert.equal(fight.config.attackModifier, 2);
  assert.equal(wound(round(fight,[6,6,1,2])).character.stamina, 20);
});

test('the iron-eater destroys gear until dislodged and its first successful hit does not wound', () => {
  let fight = start({armourEater:['breastplate','helm'],armourItem:'breastplate'},{items:{breastplate:true,helm:true}});
  fight = round(fight,[6,6,1,2]);
  assert.equal(fight.pending,null);
  assert.equal(fight.character.stamina,24);
  assert.equal(fight.character.items.breastplate,false);
  fight = round(fight,[3,3,3,3]);
  assert.equal(fight.character.items.helm,false);
  fight = wound(round(fight,[1,2,5,6]));
  assert.equal(fight.armourEaterReleased,true);
});

test('an optional escape roll can wound on failure and leave the same fight active', () => {
  const fight = start({escape:{beforeFirstRound:true,destination:'329',luckCheck:{failureDamage:2}}});
  const fail = dice([5,5]);
  const caught = combat.escapeFight(fight, fail.roll);
  assert.equal(caught.status,'active');
  assert.equal(caught.character.stamina,22);
  assert.equal(caught.character.luck,5);
  assert.equal(combat.canEscape(caught),false);
  const pass = dice([1,1]);
  assert.equal(combat.escapeFight(fight, pass.roll).destination,'329');
});

test('a poisoned hit applies the printed skill or fatal effect after accepting the wound', () => {
  const fight = round(start({incomingAffliction:{fatalOn:6,skillLossByDie:[0,0,1,2,3]}}), [6,6,1,2]);
  assert.equal(combat.resolveWound(fight,false,()=>4).character.skill,6);
  assert.equal(combat.resolveWound(fight,false,()=>6).status,'loss');
});

test('a defensive descent uses both attack penalties and only the later doubles route', () => {
  let fight = start({defenceOnlyRounds:6, openingRounds:6, openingModifier:1, attackModifier:-2,
    playerDoubleRoute:{firstRound:7,destination:'172'},win:'52'});
  for (let turn = 1; turn <= 6; turn++) {
    fight = round(fight, [1,1,6,6]);
    assert.equal(fight.events[0].playerAttack, 19);
    assert.equal(fight.pending, null);
    assert.equal(fight.enemies[0].stamina, 12);
  }
  fight = round(fight, [1,1,6,6]);
  assert.equal(fight.events[0].playerAttack, 18);
  assert.equal(fight.destination, '172');
});

test('independent enemy streaks preserve a constricting hold through an intervening opponent and a tie', () => {
  let fight = start({simultaneous:true,independentPlayerAttacks:true,enemies:[enemy(12),enemy(12)],
    hitResponses:{1:{holdAfter:2}}});
  const attack = [1,1,6,6];
  const defend = [6,6,1,1];
  for (const sequence of [[],[3]]) {
    fight = wound(round(fight, attack));
    const source = dice(sequence);
    fight = combat.resolveWound(round(fight, defend),false,source.roll);
    source.done();
  }
  assert.equal(fight.character.stamina, 17);
  fight = wound(round(fight, attack));
  fight = round(fight, [4,4,4,4]);
  assert.equal(fight.character.stamina, 14);
  fight = wound(round(fight, attack));
  fight = round(fight, attack);
  assert.equal(fight.character.stamina, 14);
  assert.equal(fight.opponentHitStates[1].holdDamage, undefined);
});

test('infection-only hits, Faith and alternate Luck damage follow encounter-specific rules', () => {
  let fight = start({infectionInsteadOfDamage:2,surviveRounds:3,win:'320'},{infection:1});
  fight = round(fight,[6,6,1,1]);
  assert.equal(fight.character.infection,3);
  assert.equal(fight.character.stamina,24);
  assert.equal(fight.pending,null);
  const entry = {section:'320', label:'Plague zombie', enemies:[enemy(6)], win:'395',
    entryCheck:{stat:'faith',dice:1,modifier:4,bypass:true}, fightInfection:2};
  fight = combat.startFight(hero({faith:8,infection:1}),entry,{},()=>4);
  assert.equal(fight.status,'bypassed');
  assert.equal(fight.character.infection,1);
  fight = combat.startFight(hero({faith:8,infection:1}),entry,{},()=>5);
  assert.equal(fight.status,'active');
  assert.equal(fight.character.infection,3);
  fight = round(start({outgoingDamage:1,luckyOutgoingDamage:2}),[1,1,6,6]);
  assert.deepEqual(combat.pendingWoundValues(fight),{damage:1,lucky:2,unlucky:0});
  assert.equal(combat.resolveWound(fight,true,()=>1).enemies[0].stamina,10);
});

test('a combat companion strikes once after the hero has fought', () => {
  let fight = combat.startFight(hero({items:{falcon:true},allyStamina:5}),
    {section:'42',label:'Encounter',enemies:[enemy(8)]},
    {combatRules:{companionAttack:{item:'falcon',name:'Falcon',allySkill:7}}});
  assert.equal(combat.canSendCombatCompanion(fight),false);
  fight = round(fight,[3,3,3,3]);
  assert.equal(combat.canSendCombatCompanion(fight),true);
  const source = dice([1,1,6,6]);
  fight = combat.sendCombatCompanion(fight,source.roll);
  source.done();
  assert.equal(fight.enemies[0].stamina,6);
  assert.equal(fight.round,1);
  assert.equal(combat.canSendCombatCompanion(fight),false);
});

test('an exact enemy Attack Strength can end the fight before wounds', () => {
  const encounter = {enemies:[{...enemy(10),skill:8}], enemyAttackEffect:{lethalOnExact:20}, loss:'162'};
  const fight = round(start(encounter, {skill:12}), [6,6,6,6]);
  assert.equal(fight.status, 'loss');
  assert.equal(fight.destination, '162');
  assert.equal(fight.pending, null);
});

test('a knockdown causes a fixed automatic hit on the following round', () => {
  const encounter = {enemies:[{...enemy(9),skill:9}], enemyAttackEffect:{exact:21,nextRoundAutomaticDamage:2}};
  let fight = wound(round(start(encounter),[6,6,5,5]));
  fight = round(fight, []);
  assert.equal(fight.character.stamina, 20);
  assert.equal(fight.round, 2);
  assert.equal(fight.pending, null);
  assert.equal(round(fight, [1,1,1,1]).round, 3);
});

test('repeated rolls renew a following-round penalty without reprieving the current round', () => {
  const encounter = {enemies:[{...enemy(14),skill:9}],enemyAttackEffect:{exact:21,nextRoundModifier:-2}};
  let fight = start(encounter);
  const playerAttack = next => next.events.find(event => event.kind === 'attack').playerAttack;
  fight = round(fight,[6,6,5,5]);
  assert.equal(playerAttack(fight),18);
  fight = round(wound(fight),[6,6,5,5]);
  assert.equal(playerAttack(fight),16);
  fight = round(wound(fight),[3,3,5,5]);
  assert.equal(playerAttack(fight),16);
  fight = round(wound(fight),[1,1,5,5]);
  assert.equal(playerAttack(fight),18);
});

test('a natural enemy dice trigger applies once for the fight, and a missile can hit on a tie', () => {
  const weakened = {enemyAttackEffect:{diceMinimum:10,attackModifier:-1}};
  let fight = round(start(weakened),[5,5,6,6]);
  assert.equal(fight.events.find(event => event.kind === 'attack').playerAttack,19);
  fight = round(wound(fight),[5,5,6,6]);
  assert.equal(fight.events.find(event => event.kind === 'attack').playerAttack,19);
  fight = round(start({enemyAttackEffect:{minimum:18,damage:1}}),[5,5,5,5]);
  assert.equal(fight.character.stamina,23);
  assert.equal(fight.pending,null);
});

test('opening spell wounds override only the specified rounds and can cause a delayed penalty', () => {
  const encounter = {incomingDamage:1,openingIncomingDamage:[3,2],incomingRoundPenalty:{round:2,modifier:-2}};
  let fight = start(encounter);
  for (const [damage, attack] of [[3,10],[2,10],[1,8],[1,10]]) {
    fight = round(fight,[6,6,1,1]);
    assert.equal(fight.pending.damage,damage);
    assert.equal(fight.events.find(event => event.kind === 'attack').playerAttack,attack);
    fight = wound(fight);
  }
});

test('destroying a secondary target removes its attack without injuring the body', () => {
  const hydra = {enemies:[{...enemy(11),name:'Body'},{...enemy(6),name:'Head'}],
    simultaneous:true,highestAttackOnly:true,victoryTarget:0,win:'365'};
  let fight = combat.selectFightTarget(start(hydra),1);
  for (let hit = 0; hit < 3; hit++) fight = wound(round(fight,[6,6,1,1,1,1]));
  assert.deepEqual(fight.enemies.map(entry=>entry.stamina),[11,0]);
  fight = round(fight,[6,6,1,1]);
  assert.equal(fight.pending.enemy,0);
  const bodyFirst = wound(round(start({...hydra,enemies:[enemy(2),enemy(6)]}),[6,6,1,1,1,1]));
  assert.equal(bodyFirst.status,'win');
  assert.equal(bodyFirst.destination,'365');
  assert.equal(bodyFirst.enemies[1].stamina,6);
});

test('each fallen opponent can be replaced once without interrupting the other opponents', () => {
  const encounter = {
    enemies:[{...enemy(2),name:'First body'},{...enemy(2),name:'Second body'}],
    simultaneous:true,highestAttackOnly:true,
    opponentReplacements:[{...enemy(2),name:'First skull'},{...enemy(2),name:'Second skull'}],
  };
  let fight = combat.selectFightTarget(start(encounter), 1);
  fight = wound(round(fight,[6,6,1,1,1,1]));
  assert.deepEqual(fight.enemies.map(entry => entry.name), ['First body','Second skull']);
  fight = wound(round(fight,[6,6,1,1,1,1]));
  assert.deepEqual(combat.activeFightOpponents(fight), [0]);
  fight = wound(round(fight,[6,6,1,1]));
  assert.equal(fight.enemies[0].name, 'First skull');
  assert.equal(fight.status, 'active');
  assert.equal(wound(round(fight,[6,6,1,1])).status, 'win');
});

test('an opening wound override applies only to the opponent who lands the hit', () => {
  const encounter = {enemies:[enemy(8),enemy(8)], simultaneous:true,highestAttackOnly:true,
    opponentOpeningDamage:[null,[3,3]]};
  let fight = start(encounter);
  for (const [first, second, damage] of [[6,3,2],[3,6,3],[3,6,2]]) {
    fight = round(fight,[1,1,first,first,second,second]);
    assert.equal(fight.pending.damage, damage);
    fight = wound(fight);
  }
});

test('opening poison is separate from wound Luck and can be prevented by a salve', () => {
  const encounter = {enemies:[enemy(8),enemy(8)], simultaneous:true,highestAttackOnly:true,
    incomingPoison:{damage:3,lastRound:1,protectionItem:'salve'}};
  const incoming = fight => round(fight,[1,1,6,6,3,3]);
  const random = dice([1,1]);
  let fight = combat.resolveWound(incoming(start(encounter)), true, random.roll);
  random.done();
  assert.equal(fight.character.stamina, 20);
  assert.equal(fight.poisonDamage, 3);
  assert.equal(wound(incoming(fight)).character.stamina, 18);
  fight = wound(incoming(start(encounter, {items:{salve:true}})));
  assert.equal(fight.character.stamina, 22);
  assert.equal(fight.poisonDamage, undefined);
});

test('heat fatigue begins only on the configured round of simultaneous combat', () => {
  let fight = start({enemies:[enemy(12),enemy(12)], simultaneous:true,highestAttackOnly:true,
    lateAttackModifier:{firstRound:5,modifier:-1}});
  for (const expected of [10,10,10,10,9]) {
    fight = round(fight,[1,1,1,1,1,1]);
    assert.equal(fight.events.find(event => event.kind === 'attack').playerAttack, expected);
    if (fight.pending) fight = wound(fight);
  }
});

test('a basilisk that fails its own Skill check is petrified before either side attacks', () => {
  const encounter = {roundStartCheck:{stat:'enemySkill',failure:{status:'win',destination:'188'}}};
  const ordinary = round(start(encounter),[4,4,1,1,6,6]);
  assert.equal(ordinary.events[0].passed, true);
  assert.equal(ordinary.pending.direction, 'outgoing');
  const petrified = round(start(encounter),[4,5]);
  assert.equal(petrified.status, 'win');
  assert.equal(petrified.destination, '188');
  assert.equal(petrified.events.some(event => event.kind === 'attack'), false);
});

test('an unsuccessful pre-round Luck test spends Luck and stops the fight', () => {
  const encounter = {roundStartCheck:{stat:'luck',failure:{status:'loss'}}};
  const fight = round(start(encounter),[4,3]);
  assert.equal(fight.character.luck, 5);
  assert.equal(fight.character.stamina, 0);
  assert.equal(fight.status, 'loss');
  assert.equal(fight.pending, null);
});

test('a spell on a lost round can heal or strengthen an enemy without offering a wound', () => {
  const encounter = {enemies:[{...enemy(11),skill:10}],
    incomingRoundEffects:[{enemySkill:1},{enemyHeal:2},{luckLoss:1},{damage:2},{damage:3},{damage:4}]};
  let fight = wound(round(start(encounter),[1,1,6,6]));
  assert.equal(fight.enemies[0].stamina,9);
  for (const [result, skill, stamina, luck, playerStamina] of [
    [1,11,9,6,24],[2,11,11,6,24],[3,11,11,5,24],[4,11,11,5,22],[5,11,11,5,19],[6,11,11,5,15],
  ]) {
    fight = round(fight,[6,6,1,1,result]);
    assert.equal(fight.pending,null);
    assert.equal(fight.enemies[0].skill,skill);
    assert.equal(fight.enemies[0].stamina,stamina);
    assert.equal(fight.character.luck,luck);
    assert.equal(fight.character.stamina,playerStamina);
  }
});

test('a pre-round hazard can hit either combatant and end the fight before attacks', () => {
  const rolls = [{enemyDamage:3},null,null,null,{damage:3},{damage:3}];
  const encounter = {enemies:[enemy(3)],openingRoundEffect:{rolls},win:'167'};
  const enemyHit = round(start(encounter),[1]);
  assert.equal(enemyHit.status,'win');
  assert.equal(enemyHit.destination,'167');
  assert.equal(enemyHit.character.stamina,24);
  assert.equal(round(start(encounter),[5,1,1,1,1]).character.stamina,21);
  assert.equal(round(start(encounter),[3,1,1,1,1]).character.stamina,24);
});

test('a spell with a fixed Skill score hits its caster’s minions on failure and stops after two rounds', () => {
  const spell = {skill:11,lastRound:2,pass:{damage:4},fail:{enemyDamage:4}};
  const encounter = {enemies:[enemy(10)],openingRoundEffect:spell};
  let fight = round(start(encounter),[6,6,1,1,1,1]);
  assert.equal(fight.enemies[0].stamina,6);
  fight = round(fight,[5,6,1,1,1,1]);
  assert.equal(fight.character.stamina,20);
  fight = round(fight,[1,1,1,1]);
  assert.equal(fight.events.some(event=>event.kind==='encounterRoll'),false);
});

test('a poison-only tail strike has no physical wound to adjust with Luck', () => {
  const attack = [{wound:1},{wound:1},{wound:1},{wound:1},{poison:{damage:3}},{poison:{damage:3}}];
  const encounter = {incomingRoundEffects:attack};
  let fight = round(start(encounter),[6,6,1,1,5]);
  assert.equal(fight.pending,null);
  assert.equal(fight.character.stamina,21);
  assert.equal(fight.poisonDamage,3);
  fight = round(fight,[6,6,1,1,4]);
  assert.equal(fight.pending.damage,1);
});

test('a strong hit by the Chieftain deals three damage only when he wins the round', () => {
  const encounter = {enemies:[{...enemy(12),skill:11}], enemyAttackWound:{minimum:20,damage:3}};
  assert.equal(round(start(encounter),[4,4,1,1]).pending.damage,2);
  assert.equal(round(start(encounter),[4,5,1,1]).pending.damage,3);
  assert.equal(round(start(encounter,{skill:12}),[4,5,6,6]).pending.direction,'outgoing');
});

test('the reflection takes the hero’s current stats regardless of editable preset values', () => {
  const fight = start({reflectCharacter:true},{skill:9,stamina:13});
  assert.equal(fight.enemies[0].skill,9);
  assert.equal(fight.enemies[0].stamina,13);
  assert.equal(fight.enemies[0].initialStamina,13);
});

test('opening Honour and Skill checks impose different combat penalties', () => {
  const encounter = entryCheck => ({section:'1',label:'Encounter',enemies:[enemy(30)],entryCheck});
  const honour = {stat:'honour',minimum:7,failAttackModifier:-2};
  let fight = combat.startFight(hero({honour:2}),encounter(honour),{},dice([4]).roll);
  assert.equal(fight.config.attackModifier,-2);
  fight = combat.startFight(hero({honour:2}),encounter(honour),{},dice([5]).roll);
  assert.equal(fight.config.attackModifier,undefined);
  const skill = {stat:'skill',fail:{damage:3},failFirstRoundModifier:-2};
  fight = combat.startFight(hero(),encounter(skill),{},dice([5,4]).roll);
  assert.equal(fight.character.stamina,21);
  fight = round(fight,[1,1,6,6]);
  assert.equal(fight.events.find(event=>event.kind==='attack').playerAttack,18);
  fight = round(wound(fight),[1,1,6,6]);
  assert.equal(fight.events.find(event=>event.kind==='attack').playerAttack,20);
});

test('opening Luck checks spend one point and apply the printed damage on either result', () => {
  const entry = {section:'1',label:'Encounter',enemies:[enemy(8)],
    entryCheck:{stat:'luck',pass:{damage:1},fail:{damage:3}}};
  for (const [values, expected] of [[[2,2],23],[[4,4],21]]) {
    const fight = combat.startFight(hero(),entry,{},dice(values).roll);
    assert.equal(fight.character.stamina,expected);
    assert.equal(fight.character.luck,5);
  }
  const alreadyApplied = combat.startFight(hero(),entry,{applyEntry:false},dice([]).roll);
  assert.equal(alreadyApplied.character.stamina,24);
  assert.equal(alreadyApplied.character.luck,6);
});

test('a polearm hit still resolves after the player kills the skeleton in the same round', () => {
  const encounter = {enemies:[{...enemy(2),skill:8}],forcedEnemyHit:{minimum:17,failSkillPenalty:-4}};
  let fight = wound(round(start(encounter,{skill:12}),[4,5,6,6]));
  assert.equal(fight.status,'active');
  assert.equal(fight.enemies[0].stamina,0);
  assert.equal(fight.pending.direction,'incoming');
  fight = combat.resolveWound(fight,false,dice([6,6]).roll);
  assert.equal(fight.status,'win');
  assert.equal(fight.character.stamina,22);
});

test('a failed Skill check after a polearm hit penalizes only the following round', () => {
  const encounter = {forcedEnemyHit:{minimum:17,failSkillPenalty:-4}};
  let fight = round(start(encounter),[4,5,6,6]);
  fight = combat.resolveWound(wound(fight),false,dice([5,4]).roll);
  assert.equal(fight.nextRoundPenalty.modifier,-4);
  fight = round(fight,[1,1,6,6]);
  assert.equal(fight.events.find(event=>event.kind==='attack').playerAttack,16);
  fight = round(wound(fight),[1,1,6,6]);
  assert.equal(fight.events.find(event=>event.kind==='attack').playerAttack,20);
});

test('the Juggernaut deals six damage once on its exact high roll, including on a tie', () => {
  const encounter = {enemies:[{...enemy(18),skill:11}],incomingDamage:3,forcedEnemyHit:{exact:23,damage:6}};
  const tied = round(start(encounter,{skill:11}),[6,6,6,6]);
  assert.equal(tied.pending.damage,6);
  let fight = wound(tied);
  assert.equal(fight.character.stamina,18);
  fight = round(fight,[6,6,1,1]);
  assert.equal(fight.pending.damage,6);
  assert.equal(wound(fight).character.stamina,12);
});

test('a spent staff charge cannot fire again and only a claw hit enables the victory injury roll', () => {
  const encounter = {enemies:[enemy(2)], incomingCharge:{damage:4,lastRound:4},
    winInjuryCheck:{requiresOrdinaryHit:true,rollAtMost:4,skillLoss:1}};
  let fight = wound(round(start(encounter),[6,6,1,1]));
  assert.equal(fight.character.stamina,20);
  assert.equal(wound(round(fight,[1,1,6,6])).character.skill,8);
  fight = wound(round(fight,[6,6,1,1]));
  assert.equal(fight.character.stamina,18);
  fight = combat.resolveWound(round(fight,[1,1,6,6]),false,dice([4]).roll);
  assert.equal(fight.character.skill,7);
});

test('escape can cost a die-based number of hits or all of the player’s gold', () => {
  let fight = start({escape:{randomHits:{damage:2,divisor:2},destination:'75'}});
  fight = combat.escapeFight(fight,dice([5]).roll);
  assert.equal(fight.character.stamina,18);
  assert.equal(fight.destination,'75');
  fight = combat.escapeFight(start({escape:{forfeitGold:true}},{gold:13}),dice([]).roll);
  assert.equal(fight.character.stamina,24);
  assert.equal(fight.character.gold,0);
  assert.equal(fight.status,'escaped');
});

test('a special attack can be chosen each round and routes on a winning roll', () => {
  const encounter = {attackModifier:-1,alternateAttack:{modifier:-2,destination:'269'}};
  const tactic = {alternateAttack:true};
  let fight = combat.roundFight(start(encounter),[],dice([4,4,5,5]).roll,tactic);
  assert.equal(fight.pending.direction,'incoming');
  fight = wound(fight);
  const ordinary = round(fight,[4,4,5,5]);
  assert.equal(ordinary.pending.direction,'outgoing');
  const disarmed = combat.roundFight(fight,[],dice([4,4,6,6]).roll,tactic);
  assert.equal(disarmed.status,'routed');
  assert.equal(disarmed.destination,'269');
});

test('breaking a weapon reduces subsequent outgoing wounds to one', () => {
  const encounter = {weaponBreakOnLossMargin:{margin:3,damage:1}};
  const intact = round(start(encounter),[1,1,6,6]);
  assert.equal(intact.pending.damage,2);
  let fight = round(wound(intact),[4,4,1,3]);
  assert.equal(fight.brokenWeapon,true);
  fight = round(wound(fight),[1,1,6,6]);
  assert.equal(fight.pending.damage,1);
});

test('the Sphere’s free attack does not spend the sword’s automatic first round', () => {
  const encounter = {enemies:[{...enemy(32),skill:17}],
    firstRoundWinItem:'mistSword',freeOpeningAttackItem:'sphere',
    enemyItemModifiers:[{key:'sphere',rounds:5,modifier:-1}],
    outgoingMiss:{minimum:6,exceptItem:'sphere'}};
  const fight = start(encounter,{items:{mistSword:true,sphere:true}});
  assert.equal(fight.pending.freeOpeningAttack,true);
  let next = wound(fight);
  assert.equal(next.round,0);
  assert.equal(next.enemies[0].stamina,30);
  next = wound(round(next,[]));
  assert.equal(next.round,1);
  assert.equal(next.enemies[0].stamina,28);
  for (const [roundNumber, expected] of [[2,18],[3,18],[4,18],[5,18],[6,19]]) {
    next = round(next,[1,1,1,1]);
    assert.equal(next.round,roundNumber);
    assert.equal(next.events.find(event=>event.kind==='attack').enemyAttack,expected);
    next = wound(next);
  }
  const missed = round(start(encounter,{items:{mistSword:true}}),[6]);
  assert.equal(missed.pending,null);
  assert.equal(missed.enemies[0].stamina,32);
  assert.equal(missed.lastRoundWon,true);
});

test('a failed Skill check revives the second skeleton only once', () => {
  const encounter = {enemies:[{...enemy(2),name:'First'},{...enemy(2),name:'Second'}],lastOpponentRevival:true,win:'332'};
  let fight = wound(round(start(encounter),[1,1,6,6]));
  fight = combat.resolveWound(round(fight,[1,1,6,6]),false,dice([5,4]).roll);
  assert.equal(fight.status,'active');
  assert.deepEqual(fight.enemies.map(enemy=>enemy.stamina),[0,2]);
  fight = wound(round(fight,[1,1,6,6]));
  assert.equal(fight.status,'win');
  assert.equal(fight.destination,'332');
});

test('the first failed Skill check after a Stalker hit applies the printed penalties exactly once', () => {
  const encounter = {incomingCheck:{stat:'skill',once:true,attackModifier:-2,nextFightPenalty:-1}};
  let fight = combat.resolveWound(round(start(encounter),[6,6,1,1]),false,dice([4,4]).roll);
  assert.equal(fight.config.attackModifier,undefined);
  fight = combat.resolveWound(round(fight,[6,6,1,1]),false,dice([5,4]).roll);
  assert.equal(fight.config.attackModifier,-2);
  fight = wound(round(fight,[6,6,1,1]));
  assert.equal(fight.config.attackModifier,-2);
  assert.equal(fight.character.nextFightPenalty,-1);
});

test('the mirror demon drains Stamina before either resistance check and routes on failure', () => {
  const encounter = {incomingCheck:{stat:'skill',enemySkillFirst:true,destination:'361'},
    alternateAttack:{check:{stat:'skill',modifier:3,damage:2},destination:'174'}};
  const hit = round(start(encounter),[6,6,1,1]);
  let fight = combat.resolveWound(hit,false,dice([4,4,5,4]).roll);
  assert.equal(fight.character.stamina,22);
  assert.equal(fight.destination,'361');
  fight = combat.roundFight(start(encounter),[],dice([2,3]).roll,{alternateAttack:true});
  assert.equal(fight.character.stamina,22);
  assert.equal(fight.destination,'174');
  assert.equal(fight.status,'win');
});

test('longbow and crossbow can open against the acolyte with their printed Skill modifiers', () => {
  const bow = {maxShots:1,itemKeys:['longbow','crossbow'],penaltyItem:'longbow',exemptItem:'crossbow',
    penalty:1,noLuckRetry:true};
  const encounter = {enemies:[enemy(9),enemy(9)],bow};
  let fight = start(encounter,{arrows:1,items:{longbow:true}});
  assert.equal(combat.canShootBow(fight),true);
  fight = combat.shootBow(fight,dice([4,4]).roll);
  assert.equal(fight.pending,null);
  assert.equal(fight.enemies[0].stamina,9);
  assert.equal(fight.character.arrows,0);
  fight = combat.shootBow(start(encounter,{arrows:1,items:{longbow:true,crossbow:true}}),dice([4,4]).roll);
  assert.equal(fight.enemies[0].stamina,7);
  assert.equal(fight.enemies[1].stamina,9);
});

test('opening poison remains distinct from the opening wound, and the salve stops it', () => {
  const encounter = {entry:{stamina:2,poisonDamage:2,protectionItem:'poisonSalve'}};
  assert.equal(start(encounter).poisonDamage,2);
  assert.equal(start(encounter).character.stamina,20);
  const protectedFight = start(encounter,{items:{poisonSalve:true}});
  assert.equal(protectedFight.poisonDamage,undefined);
  assert.equal(protectedFight.character.stamina,22);
});

test('the reflection’s free blow can be used once in the encounter', () => {
  const encounter = {alternateAttack:{freeDamage:2,once:true}};
  const tactic = {alternateAttack:true};
  let fight = combat.roundFight(start(encounter),[],dice([]).roll,tactic);
  assert.equal(fight.pending.damage,2);
  fight = wound(fight);
  assert.equal(fight.enemies[0].stamina,10);
  assert.equal(combat.canUseAlternateAttack(fight),false);
  assert.throws(()=>combat.roundFight(fight,[],dice([]).roll,tactic), /unavailable/);
});

test('a remaining double-strike round compares both player rolls with the same enemy roll', () => {
  let fight = start({}, {bonusAttackRounds:1});
  fight = round(fight,[3,3,6,6,5,5]);
  assert.equal(fight.character.bonusAttackRounds,0);
  assert.equal(fight.events.find(event=>event.kind==='secondAttack').playerAttack,18);
  fight = wound(fight);
  assert.equal(fight.pending.direction,'outgoing');
  fight = wound(fight);
  assert.equal(fight.enemies[0].stamina,8);
  assert.equal(fight.pending,null);
  fight = round(fight,[6,6,1,1]);
  assert.equal(fight.pending.direction,'incoming');
});

test('a weapon guard blocks the first weapon hit from each opponent until dispelled by an attack total', () => {
  const encounter = {enemies:[{...enemy(12),weaponAttack:true},{...enemy(10),weaponAttack:true}],
    simultaneous:true,highestAttackOnly:true,weaponGuard:{item:'stoneSkin',dispelAt:21}};
  let fight = start(encounter,{items:{stoneSkin:true}});
  fight = round(fight,[1,1,6,6,2,2]);
  assert.equal(fight.pending.guarded,true);
  assert.throws(()=>combat.resolveWound(fight,true),/already blocked/);
  fight = wound(fight);
  assert.equal(fight.character.stamina,24);
  fight = wound(round(fight,[1,1,6,6,2,2]));
  assert.equal(fight.character.stamina,22);
  fight = wound(round(fight,[1,1,2,2,6,6]));
  assert.equal(fight.character.stamina,22);
  let dispelled = start({...encounter,enemies:[{...enemy(12),skill:9,weaponAttack:true}]},{items:{stoneSkin:true}});
  dispelled = round(dispelled,[1,1,6,6]);
  assert.equal(dispelled.character.items.stoneSkin,false);
  assert.equal(dispelled.pending.guarded,undefined);
  assert.equal(wound(dispelled).character.stamina,22);
});

test('a sword favor can replace a pending sword hit with six damage and spend one use', () => {
  const encounter = {enemies:[enemy(10)],swordFavorDamage:6};
  const sword = {key:'sword',slot:'weapon',woundDamage:2,sword:true};
  const setup = combat.startFight(hero({items:{sword:true},swordFavors:1}),encounter,{items:[sword],combatRules:{}});
  const pending = combat.roundFight(setup,[sword],dice([1,1,6,6]).roll);
  assert.equal(combat.swordFavorDamage(pending),6);
  assert.throws(()=>combat.resolveWound(pending,true,undefined,{useSwordFavor:true}),/unavailable/);
  const hit = combat.resolveWound(pending,false,undefined,{useSwordFavor:true});
  assert.equal(hit.enemies[0].stamina,4);
  assert.equal(hit.character.swordFavors,0);
  assert.equal(combat.swordFavorDamage(combat.roundFight(hit,[sword],dice([1,1,6,6]).roll)),0);
});

test('a double strike in a group only creates a second wound when both rolls beat every opponent', () => {
  const encounter = {enemies:[enemy(9),enemy(10)], simultaneous:true,highestAttackOnly:true};
  let fight = start(encounter,{bonusAttackRounds:2});
  fight = wound(round(fight,[6,6,1,1,4,4,5,5]));
  assert.equal(fight.pending,null);
  fight = wound(round(fight,[6,6,5,5,1,1,2,2]));
  assert.equal(fight.pending.direction,'outgoing');
  fight = wound(fight);
  assert.deepEqual(fight.enemies.map(entry=>entry.stamina),[3,10]);
  assert.equal(fight.character.bonusAttackRounds,0);
});

test('delayed reinforcements can start early when left alone', () => {
  const formation = {enemies:[enemy(2),enemy(8)], simultaneous:true,highestAttackOnly:true,
    opponentEntryRounds:[1,5],advanceWhenAlone:true};
  const fight = wound(round(start(formation),[6,6,1,1]));
  assert.deepEqual(combat.activeFightOpponents(fight),[1]);
  assert.equal(round(fight,[6,6,1,1]).pending.enemy,1);
});

test('Presence sizes a group and an incoming wound can exhaust Presence before Stamina', () => {
  const group = start({presenceStaminaDivisor:2,enemies:[enemy(10)]},{presence:7});
  assert.equal(group.enemies[0].stamina,13);
  const spectre = start({incomingPresenceLoss:1},{presence:1});
  const fight = wound(round(spectre,[6,6,1,1]));
  assert.equal(fight.character.presence,0);
  assert.equal(fight.character.stamina,22);
  assert.equal(fight.status,'loss');
});

test('each breath check can spend Luck and the threshold counterattack happens once unless bypassed by a killing blow', () => {
  const rule = {roundHazard:{timing:'start',rollAtMost:3,damage:2,bonusItem:{key:'ruby',modifier:1},luckBonus:2},
    enemyStaminaCounterattack:{threshold:3},enemies:[enemy(5)]};
  let fight = start(rule,{items:{ruby:true}});
  const random = dice([1,1,1,6,6]);
  fight = combat.roundFight(fight,[],random.roll,{spendHazardLuck:true});
  random.done();
  assert.equal(fight.character.luck,5);
  assert.equal(fight.character.stamina,24);
  fight = combat.resolveWound(fight,false,dice([4]).roll);
  assert.equal(fight.character.stamina,20);
  fight = wound(round(fight,[2,1,1,6,6]));
  assert.equal(fight.character.stamina,18);
  fight = wound(round(fight,[6,1,1,6,6]));
  assert.equal(fight.status,'win');
  assert.equal(fight.character.stamina,18);
  const finish = combat.resolveWound(round(start({...rule,enemies:[enemy(4)]}),[6,1,1,6,6]),true,dice([1,1]).roll);
  assert.equal(finish.status,'win');
  assert.equal(finish.character.stamina,24);
});

test('a heart strike needs a winning round and then a five or six', () => {
  const encounter = {enemies:[{...enemy(0),unavailableStats:['stamina']}],
    unwoundable:true,decisiveRoll:{outgoingMinimum:5},win:88};
  let fight = start(encounter);
  fight = round(fight,[1,1,6,6,4]);
  assert.equal(fight.status,'active');
  assert.equal(fight.pending,null);
  fight = wound(round(fight,[6,6,1,1]));
  assert.equal(fight.character.stamina,22);
  assert.equal(round(fight,[1,1,6,6,5]).destination,88);
});

test('the winner of a non-tied Doppelganger round rerolls for doubles without wounds', () => {
  const encounter = {unwoundable:true,decisiveRoll:{doubles:true},win:316};
  const fight = start(encounter);
  assert.equal(round(fight,[3,3,3,3]).pending,null);
  const miss = round(fight,[6,6,1,1,1,2]);
  assert.equal(miss.status,'active');
  assert.equal(miss.character.stamina,24);
  assert.equal(round(miss,[6,6,1,1,4,4]).status,'loss');
  assert.equal(round(miss,[1,1,6,6,2,2]).destination,316);
});

test('a forced new combat phase follows two losses even with a tie in between', () => {
  let fight = start({roundLossLimit:{count:2,destination:117}});
  fight = wound(round(fight,[6,6,1,1]));
  fight = round(fight,[3,3,3,3]);
  fight = round(fight,[6,6,1,1]);
  assert.equal(fight.status,'routed');
  assert.equal(fight.destination,117);
  assert.equal(fight.character.stamina,22);
  assert.equal(fight.pending,null);
});

test('the hunchback reduces Skill without wounding, and retreats after the first player win', () => {
  let fight = start({skillInPlaceOfStamina:2,firstWinningRound:391});
  fight = round(fight,[6,6,1,1]);
  assert.equal(fight.character.skill,6);
  assert.equal(fight.character.stamina,24);
  fight = round(fight,[1,1,6,6]);
  assert.equal(fight.status,'routed');
  assert.equal(fight.destination,391);
});

test('one lost round against the plague bearer ends combat immediately', () => {
  const fight = round(start({immediateLossOnIncoming:true}),[6,6,1,1]);
  assert.equal(fight.status,'loss');
  assert.equal(fight.pending,null);
});

test('a Gorgon bite is in addition to the wound assessed for a lost round', () => {
  const fight = round(start({incomingExtraDamageDie:true,skillPenalty:2}),[3,3,3,3]);
  assert.equal(fight.pending.damage,2);
  const result = combat.resolveWound(fight,true,dice([1,1,5]).roll);
  assert.equal(result.character.stamina,18);
  assert.equal(result.character.luck,5);
});

test('a lantern removes the rolled number of sequential mummies and a six bypasses combat', () => {
  const opponent = {enemies:Array.from({length:6},()=>enemy(12)),requiredItem:'lantern',
    consumeItem:'lantern',removeOpponentsByDie:true,win:102};
  assert.throws(()=>combat.startFight(hero(),opponent),/Required combat item/);
  const prepared = hero({items:{lantern:true}});
  const fight = combat.startFight(prepared,opponent,{},dice([2]).roll);
  assert.equal(fight.enemies.length,4);
  assert.equal(fight.character.items.lantern,false);
  const bypass = combat.startFight(prepared,opponent,{applyEntry:false},dice([6]).roll);
  assert.equal(bypass.status,'bypassed');
  assert.equal(bypass.destination,102);
});

test('the optional dagger attack works only in the printed ally duel and consumes one dagger', () => {
  const dagger = {key:'dagger',damage:2,sections:['131'],hitMinimum:4};
  const prepared = hero({items:{dagger:true}});
  const fight = combat.startFight(prepared,{section:'131',enemies:[enemy(6)],
    duel:{name:'Eagle',allySkill:6,allyStamina:11,startAtPrintedStamina:true}});
  assert.equal(fight.character.allyStamina,11);
  assert.equal(combat.canUseProjectile(start({}, {items:{dagger:true}}),dagger),false);
  assert.equal(combat.useProjectile(fight,dagger,dice([3]).roll).enemies[0].stamina,6);
  const hit = combat.useProjectile(fight,dagger,dice([4]).roll);
  assert.equal(hit.enemies[0].stamina,4);
  assert.equal(combat.canUseProjectile(hit,dagger),false);
});

test('the vampire allows escape after a won round even when the ordinary sword cannot wound it', () => {
  const rules = {itemRequiredToWound:'silverDagger',escape:{afterWinningRound:true,damage:0,destination:172}};
  let fight = round(start(rules),[1,1,6,6]);
  assert.equal(fight.pending,null);
  assert.equal(fight.enemies[0].stamina,12);
  assert.equal(combat.escapeFight(fight).destination,172);
  fight = wound(round(start(rules,{items:{silverDagger:true}}),[1,1,6,6]));
  assert.equal(fight.enemies[0].stamina,10);
});

test('a flying opponent keeps their printed Skill and allows up to three unwounding escape attempts', () => {
  let fight = start({enemiesAttackModifier:-2, opposedTest:{success:255,failure:351,tieWins:true,attempts:3}});
  for (let attempt=0; attempt<2; attempt++) {
    fight = round(fight,[4,4,1,1]);
    assert.equal(fight.status,'active');
    assert.equal(fight.character.stamina,24);
  }
  fight = round(fight,[4,4,3,3]);
  assert.equal(fight.enemies[0].skill,8);
  assert.equal(fight.destination,255);
});

test('an ally duel leaves the player unharmed and carries damage into the second phase', () => {
  let fight = start({duel:{name:'Istu',allySkill:12,allyStamina:15,continueAsPlayer:true},stopOnIncoming:6},
    {allyStamina:2});
  fight = round(fight,[1,1,6,6]);
  assert.equal(fight.enemies[0].stamina,10);
  fight = round(fight,[6,6,1,1]);
  assert.equal(fight.allyDueling,false);
  assert.equal(fight.character.allyStamina,0);
  assert.equal(fight.enemies[0].stamina,10);
  fight = round(fight,[6,6,1,1]);
  assert.equal(fight.destination,6);
  assert.equal(fight.character.stamina,24);
});

test('Istu loses three Stamina once for joining melee, even if the player cancels', () => {
  let fight = combat.startFight(hero({allyStamina:15,items:{istu:true}}),{enemies:[enemy(8)]},
    {combatRules:{allySupport:{name:'Istu',item:'istu',allySkill:12,staminaCost:3}}});
  fight = round(fight,[1,1,1,1,1,1]);
  assert.equal(fight.enemies[0].stamina,6);
  assert.equal(fight.character.allyStamina,15);
  fight = combat.cancelFight(fight);
  assert.equal(fight.character.allyStamina,12);
  assert.throws(()=>combat.cancelFight(fight),/No active fight/);
});

test('an enchanted sword uses one charge on qualified melee and no charges on other opponents', () => {
  const sword = {key:'sword',slot:'weapon',woundDamage:2,chargedDamage:{targetFlag:'vulnerable',damage:3}};
  const options = {items:[sword],combatRules:{}};
  const character = hero({items:{sword:true},enchantmentFights:1});
  let fight = combat.startFight(character,{enemies:[{...enemy(8),vulnerable:true}]},options);
  fight = round(fight,[3,3,3,3]);
  assert.equal(fight.character.enchantmentFights,0);
  for (let life of [5,2]) {
    fight = wound(round(fight,[1,1,6,6]));
    assert.equal(fight.enemies[0].stamina,life);
  }
  fight = wound(round(combat.startFight(character,{enemies:[enemy(8)]},options),[1,1,6,6]));
  assert.equal(fight.enemies[0].stamina,6);
  assert.equal(fight.character.enchantmentFights,1);
});

test('a potion replaces one shot without using an arrow or triggering an arrow Luck check', () => {
  const rules={bow:{maxShots:1,only:true,alternativeItem:'potion',onSkip:55,onExhausted:234}};
  const changes={items:{bow:true,potion:true},arrows:6};
  const initial=start(rules,changes);
  assert.equal(round(initial,[]).destination,55);
  const fight=combat.throwBowAlternative(initial,dice([4,4,5]).roll);
  assert.equal(fight.enemies[0].stamina,7);
  assert.equal(fight.character.arrows,6);
  assert.equal(fight.character.items.potion,false);
  assert.equal(fight.destination,234);
  const miss=combat.throwBowAlternative(initial,dice([6,6]).roll);
  assert.equal(miss.pending,null);
  assert.equal(miss.destination,234);
});

test('opening arrows spend ammunition, allow a Luck retry on a miss, and stop at melee', () => {
  let fight = start({bow:{maxShots:3}}, {items:{bow:true},arrows:6});
  const hit = dice([4,4]);
  fight = combat.shootBow(fight,hit.roll);
  hit.done();
  assert.equal(fight.enemies[0].stamina,10);
  assert.equal(fight.character.arrows,5);

  const miss = dice([6,6]);
  fight = combat.shootBow(fight,miss.roll);
  miss.done();
  assert.equal(fight.pending.direction,'bowMiss');
  assert.equal(combat.canShootBow(fight),false);
  const lucky = dice([2,3]);
  fight = combat.resolveWound(fight,true,lucky.roll);
  lucky.done();
  assert.equal(fight.enemies[0].stamina,8);
  assert.equal(fight.character.arrows,4);
  assert.equal(fight.character.luck,5);

  fight = round(fight,[3,3,3,3]);
  assert.equal(combat.canShootBow(fight),false);
});

test('unlucky bow retry breaks the string and sends a ranged-only encounter to its miss route', () => {
  let fight = start({bow:{maxShots:2,only:true,onHit:297,onExhausted:207}}, {items:{bow:true},arrows:6});
  const miss = dice([6,6]);
  fight = combat.shootBow(fight,miss.roll);
  miss.done();
  const unlucky = dice([6,6]);
  fight = combat.resolveWound(fight,true,unlucky.roll);
  unlucky.done();
  assert.equal(fight.status,'routed');
  assert.equal(fight.destination,207);
  assert.equal(fight.bow.stringBroken,true);
  assert.equal(fight.enemies[0].stamina,12);
  assert.equal(fight.character.arrows,5);
  assert.equal(fight.character.luck,5);
});

test('non-wounding contests distinguish a tie, an enemy streak, and a player streak', () => {
  const setup = {nonWoundingRounds:true,winsInARow:2,consecutiveLoss:{count:2,destination:83},win:134};
  let fight = round(start(setup),[1,1,6,6]);
  assert.equal(fight.enemies[0].stamina,12);
  assert.equal(fight.pending,null);
  fight = round(fight,[3,3,3,3]);
  fight = round(fight,[6,6,1,1]);
  assert.equal(fight.status,'active');
  fight = round(fight,[6,6,1,1]);
  assert.equal(fight.destination,83);
  assert.equal(fight.character.stamina,24);
  fight = round(round(start(setup),[1,1,6,6]),[1,1,6,6]);
  assert.equal(fight.destination,134);
  assert.equal(fight.enemies[0].stamina,12);
});

test('counted hits and a reflected-outcome attack leave ordinary wound counters unused', () => {
  let fight = round(start({countIncomingHits:true}),[6,6,1,1]);
  assert.equal(fight.pending,null);
  assert.equal(fight.character.stamina,24);
  assert.equal(fight.events.at(-1).kind,'countedHit');
  fight = round(start({stopOnIncoming:6}),[6,6,1,1]);
  assert.equal(fight.destination,6);
  assert.equal(fight.status,'loss');
  assert.equal(fight.pending,null);
});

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

test('Zagor group combat takes one wound when two opponents tie above the player', () => {
  const encounter = {enemies:[enemy(8),enemy(8)], simultaneous:true,highestAttackOnly:true,anyHigherEnemyWins:true};
  let fight = round(start(encounter),[1,1,6,6,6,6]);
  assert.equal(fight.pending.direction,'incoming');
  fight = wound(fight);
  assert.equal(fight.character.stamina,22);
  fight = round(fight,[6,6,6,6,3,3]);
  assert.equal(fight.pending,null);
});

test('the important Zagor thresholds and exceptional dice rolls route independently of victory', () => {
  let fight = start({enemies:[enemy(4)], enemySurrendersAt:2,enemySurrenderDestination:'264',win:'54'});
  fight = wound(round(fight,[1,1,6,6]));
  assert.equal(fight.status,'routed');
  assert.equal(fight.destination,'264');

  fight = start({enemies:[enemy(8),enemy(8)], simultaneous:true,highestAttackOnly:true,anyHigherEnemyWins:true,
    enemyDiceRoute:{opponent:1,minimum:11,destination:'336',loss:true}});
  fight = round(fight,[6,6,5,6,5,6]);
  assert.equal(fight.status,'loss');
  assert.equal(fight.destination,'336');
});

test('Zagor character profiles roll the printed number of dice and Fast Hands resolves one wound', () => {
  const random = dice([4,1,2,3,5,1,2,3]);
  const character = combat.newCharacter({profile:'sallazar',startingBonuses:{skill:4,stamina:6,luck:3},
    staminaDice:3,rollGold:{dice:3,bonus:2},provisions:12,extraStats:{bonusAttackRounds:0}},random.roll);
  random.done();
  assert.deepEqual([character.profile,character.skill,character.stamina,character.luck,character.gold],
    ['sallazar',8,12,8,8]);

  let fight = start({profileAttackModifiers:{sallazar:-2},extraAttackBestOnly:true},
    {profile:'sallazar',bonusAttackRounds:1});
  fight = wound(round(fight,[1,1,5,5,6,6]));
  assert.equal(fight.enemies[0].stamina,10);
  assert.equal(fight.character.bonusAttackRounds,0);
});

test('a Hellhorn whip hit rolls once for damage and restores temporary Skill after combat', () => {
  let fight = start({enemies:[enemy(2)],incomingDamageByDie:[1,2,2,2,2,4],
    incomingSkillLossByDie:[0,0,0,0,1,0],temporaryWoundSkillLoss:true});
  fight = wound(round(fight,[6,6,1,1,5]));
  assert.equal(fight.character.skill,7);
  assert.equal(fight.character.stamina,22);
  fight = wound(round(fight,[1,1,6,6]));
  assert.equal(fight.status,'win');
  assert.equal(fight.character.skill,8);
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

test('armoured opponents cannot be wounded and can be survived by time or Luck',()=>{
  const entry={unwoundable:true,incomingDamage:3,enemies:[{...enemy(12),stamina:null}],win:43};
  let fight=round(start({...entry,surviveRounds:2}),[1,1,6,6]);
  assert.equal(fight.pending,null);
  fight=wound(round(fight,[6,6,1,1]));
  assert.equal(fight.character.stamina,21);
  assert.equal(fight.destination,43);

  fight=round(start({...entry,roundLuckToWin:43}),[1,1,6,6,6,6]);
  assert.equal(fight.status,'active');
  assert.equal(fight.character.luck,5);
  fight=round(fight,[2,2,2,2,1,1]);
  assert.equal(fight.status,'win');
  assert.equal(fight.destination,43);
});

test('round-start Luck can break off a fight without spending luck',()=>{
  const entry={startLuckToContinue:9,stopAtEnemyStamina:3,win:146,enemies:[enemy(5)]};
  let fight=round(start(entry),[6,6]);
  assert.equal(fight.destination,9);
  assert.equal(fight.character.luck,6);
  fight=wound(round(start(entry),[1,1,1,1,6,6]));
  assert.equal(fight.destination,146);
  assert.equal(fight.character.luck,6);
});

test('separate group attacks can be defended or counterattacked depending on training',()=>{
  const entry={simultaneous:true,enemies:[enemy(4),enemy(4)]};
  const combatRules={independentPlayerAttacks:true,alternateMultiStrikeItem:'training'};
  for(const training of [false,true]){
    let fight=combat.startFight(hero({items:{training}}),entry,{combatRules});
    fight=wound(round(fight,[1,1,6,6]));
    fight=round(fight,[1,1,6,6]);
    if(training)fight=wound(fight);
    else assert.equal(fight.pending,null);
    assert.deepEqual(fight.enemies.map(enemy=>enemy.stamina),[2,training?2:4]);
  }
});

test('entry rolls apply to the printed number of opponents and to terror survivors',()=>{
  const enemies=Array.from({length:6},(_,n)=>({...enemy(8),name:String(n+1)}));
  const random=dice([3]);
  const group=combat.startFight(hero(),{enemies,randomOpponentCount:true},{},random.roll);
  assert.deepEqual(group.enemies.map(enemy=>enemy.name),['1','2','3']);
  random.done();
  const entry={enemies:[enemy(8)],terrorEntry:true};
  const shielded=combat.startFight(hero({companions:5}),entry,{},dice([2]).roll);
  assert.equal(shielded.character.companions,2);
  assert.equal(combat.attackModifier(shielded,[]),2);
  const exposed=combat.startFight(hero({companions:1}),entry,{},dice([2]).roll);
  assert.equal(exposed.character.stamina,18);
  assert.equal(exposed.character.luck,4);
  assert.equal(combat.attackModifier(exposed,[]),0);
});

test('encounter dice, a broken sword, skill growth and a curse follow their distinct rules',()=>{
  let fight=round(start({extraEnemyDieUnless:'acrobatics'}),[1,2,6,3,3]);
  assert.equal(fight.pending.direction,'incoming');
  fight=round(start({extraEnemyDieUnless:'acrobatics'},{items:{acrobatics:true}}),[1,2,3,3]);
  assert.equal(fight.pending.direction,'outgoing');

  fight=round(start({weaponBreakOnEnemyDouble:'sword',enemySkillGainOnHit:1},{items:{sword:true}}),[4,4,1,1]);
  assert.equal(fight.character.items.sword,false);
  assert.equal(fight.character.skill,7);
  assert.equal(fight.enemies[0].skill,9);

  fight=round(start({woundLuckModifier:1,roundHazard:{timing:'start',damage:1}}),[1,1,6,6]);
  assert.equal(fight.character.stamina,23);
  fight=combat.resolveWound(fight,true,dice([3,3]).roll);
  assert.equal(fight.enemies[0].stamina,11);
});

test('healing uses damage actually dealt and plague is checked after each defeated enemy',()=>{
  let fight=wound(round(start({restoreDamageDealt:true,enemies:[enemy(1)]},{stamina:10}),[1,1,6,6]));
  assert.equal(fight.character.stamina,11);
  fight=round(start({plagueAfterDefeat:true,enemies:[enemy(1),enemy(1)]}),[1,1,6,6]);
  fight=combat.resolveWound(fight,false,dice([6]).roll);
  assert.equal(fight.status,'loss');
  assert.equal(fight.character.stamina,0);
  assert.equal(fight.enemies[1].stamina,1);
});

test('equipment can bypass an encounter or select its printed destination without spending unrelated items',()=>{
  const entry={enemies:[enemy(1)],win:312,winByItem:{key:'stake',destination:352},bypass:{requiredItem:'hexalpha',destination:90}};
  assert.throws(()=>combat.bypassFight(combat.startFight(hero(),entry)),/Cannot bypass/);
  const withHexalpha=combat.startFight(hero({items:{hexalpha:true}}),entry);
  assert.equal(combat.bypassFight(withHexalpha).destination,90);
  assert.equal(combat.bypassFight(withHexalpha).character.items.hexalpha,true);
  const initial=combat.startFight(hero({items:{stake:true,chain:true}}),entry,{combatRules:{chainBypassItem:'chain'}});
  const bound=combat.bindFight(initial);
  assert.equal(bound.destination,352);
  assert.equal(bound.character.items.chain,false);
  assert.equal(bound.character.items.stake,true);
  assert.throws(()=>combat.bindFight(bound));
});

test('a player chooses both the reserve and the target in a limited simultaneous fight', () => {
  let fight = start({simultaneous:true,selectableReserve:true,enemies:[enemy(2),enemy(4),enemy(8)]});
  assert.deepEqual(combat.activeFightOpponents(fight), [0,1]);
  fight = combat.selectFightReserve(fight, 0);
  assert.equal(fight.target, 1);
  assert.deepEqual(combat.activeFightOpponents(fight), [1,2]);
  fight = combat.selectFightTarget(fight, 2);
  fight = round(fight, [6,6,1,1]);
  assert.throws(() => combat.selectFightReserve(fight, 1), /during this attack/);
  fight = wound(round(fight, [1,1]));
  assert.deepEqual(fight.enemies.map(enemy => enemy.stamina), [2,4,6]);
});

test('an unwoundable opponent retreats on the consecutive or total wins threshold and can still hurt the player', () => {
  const encounter = {unwoundable:true,totalRoundWins:7,winsInARow:3,win:253};
  let fight = start(encounter);
  for (let turn = 0; turn < 3; turn++) fight = round(fight, [1,1,6,6]);
  assert.equal(fight.destination, 253);
  assert.equal(fight.status, 'win');
  fight = start(encounter);
  fight = wound(round(fight, [6,6,1,1]));
  assert.equal(fight.character.stamina, 22);
  for (let turn = 0; turn < 6; turn++) {
    fight = round(fight, [1,1,6,6]);
    fight = round(fight, [3,3,3,3]);
  }
  assert.equal(fight.status, 'active');
  assert.equal(round(fight, [1,1,6,6]).destination, 253);
});

test('a shield blocks odd-round wounds and changes the shield-specific group to sequential combat', () => {
  let fight = combat.startFight(hero({items:{shield:true}}), {
    simultaneous:true,sequentialWithItem:'shield',enemies:[enemy(8),enemy(8)],
  }, {combatRules:{oddRoundGuardItem:'shield'}});
  assert.equal(fight.config.simultaneous, false);
  fight = round(fight, [6,6,1,1]);
  assert.equal(fight.pending.guarded, true);
  fight = wound(fight);
  assert.equal(fight.character.stamina, 24);
  assert.equal(wound(round(fight, [6,6,1,1])).character.stamina, 22);
});

test('wound limits persist the provision penalty, and even-round damage is applied once', () => {
  const rule = {incomingWoundLimit:{count:2,marksItem:'poisoned'}};
  let fight = wound(round(start(rule), [6,6,1,1]));
  assert.equal(fight.character.items.poisoned, true);
  const character = {...fight.character,stamina:15};
  assert.equal(combat.recover(character, 'provision', {provisionModifier:{item:'poisoned',healing:3}}).stamina, 18);
  fight = wound(round(fight, [6,6,1,1]));
  assert.equal(fight.status, 'loss');
  assert.equal(fight.character.stamina, 0);
  fight = start({roundHazard:{timing:'end',every:2,damage:1}});
  fight = round(fight,[1,1,1,1]);
  assert.equal(fight.character.stamina, 24);
  fight = round(fight,[1,1,1,1]);
  assert.equal(fight.character.stamina, 23);
});

test('a tail counterattack rolls after a winning round only while the target remains alive', () => {
  const rule = {roundHazard:{timing:'end',afterNonlethalWin:true,rollAtLeast:5,damage:2},enemies:[enemy(4)]};
  let fight = round(start(rule), [1,1,6,6]);
  fight = combat.resolveWound(fight, false, dice([5]).roll);
  assert.equal(fight.character.stamina, 22);
  fight = combat.resolveWound(round(fight, [1,1,6,6]), false, dice([]).roll);
  assert.equal(fight.status, 'win');
  assert.equal(fight.character.stamina, 22);
});

test('an extra roll on a lost round can apply a wound and resume or end the fight', () => {
  const rules = {incomingDieResults:{1:{destination:45},6:{damage:1}}};
  let fight = combat.resolveWound(round(start(rules), [6,6,1,1]), false, dice([6]).roll);
  assert.equal(fight.status, 'active');
  assert.equal(fight.character.stamina, 21);
  fight = combat.resolveWound(round(fight, [6,6,1,1]), false, dice([1]).roll);
  assert.equal(fight.destination, 45);
  assert.equal(fight.character.stamina, 19);
});

test('relative enemy Skill, damage threshold and three-die opening check use live combat scores', () => {
  let fight = start({opponentSkillOffsets:[-3],incomingDamageLimit:{amount:4,destination:43}});
  assert.equal(fight.enemies[0].skill, 5);
  fight = wound(round(fight, [6,6,1,1]));
  fight = wound(round(fight, [6,6,1,1]));
  assert.equal(fight.destination, 43);
  const opener = {entry:{stamina:2},entryCheck:{stat:'stamina',dice:3,failStatus:'loss'},enemies:[enemy(8)]};
  fight = combat.startFight(hero({stamina:12}), opener, {}, dice([4,4,4]).roll);
  assert.equal(fight.status, 'loss');
  assert.equal(fight.character.stamina, 0);
  fight = combat.startFight(hero({stamina:12}), opener, {}, dice([3,3,4]).roll);
  assert.equal(fight.status, 'active');
  assert.equal(fight.character.stamina, 10);
  assert.equal(round(start({playerDoubleWin:true,win:366}), [6,6,1,1]).destination, 366);
});
