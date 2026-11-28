import test from 'node:test';
import assert from 'node:assert/strict';
import {damageExpression, rollDamage, rollCheck, rollAttack, rollSave} from '../../../public/js/battlesim/engines/d20/dice.js';
import {mitigateDamage, applyDamage, healDamage, reduceMaximumHp} from '../../../public/js/battlesim/engines/d20/damage.js';
import {startD20Fight, validateD20Fight, d20Action} from '../../../public/js/battlesim/engines/d20/core.js';

test('two-player boss scaling keeps one opponent and preserves prior wounds', () => {
  const boss = combatant('Boss', {hp:10, maxHp:13, ac:16});
  const preset = {...encounter([boss]), contextRules:{secondPlayerSetup:true}, options:{scaleBossWithSecondPlayer:true}};
  const solo = startD20Fight(combatant('Player'), preset);
  assert.equal(solo.groups.length, 1);
  assert.equal(solo.groups[0].hp, 10);
  const duo = startD20Fight(combatant('Player'), preset, [combatant('Second player')], {secondPlayer:true});
  assert.equal(duo.groups.length, 1);
  assert.equal(duo.groups[0].ac, 18);
  assert.equal(duo.groups[0].maxHp, 19);
  assert.equal(duo.groups[0].hp, 16);
  assert.throws(() => startD20Fight(combatant('Player'), {...preset, profiles:[boss,boss]}, [], {secondPlayer:true}), /fight alone/);
});

test('attack natural results differ from saving throws', () => {
  assert.equal(rollAttack(-100, 100, {dice:[20]}).hit, true);
  assert.equal(rollAttack(100, 1, {dice:[1]}).hit, false);
  assert.equal(rollSave(-10, 14, {dice:[20]}).success, false);
  assert.equal(rollSave(20, 14, {dice:[1]}).success, true);
});

test('advantage and disadvantage cancel rather than stacking dice', () => {
  assert.equal(rollCheck(2, {advantage:true, dice:[3, 18]}).total, 20);
  assert.equal(rollCheck(2, {disadvantage:true, dice:[3, 18]}).total, 5);
  assert.equal(rollCheck(2, {advantage:true, disadvantage:true, dice:[7]}).total, 9);
  assert.throws(() => rollCheck(2, {advantage:true, dice:[7]}));
});

test('critical hits double each damage component dice but not its modifier', () => {
  assert.equal(rollDamage('2d6+3', {critical:true, dice:[1, 2, 3, 4]}).amount, 13);
  assert.equal(rollDamage('3d6', {critical:true, dice:[1, 1, 1, 1, 1, 1]}).amount, 6);
  assert.equal(rollDamage('1d4-3', {dice:[1]}).amount, 0);
  assert.equal(rollDamage('5', {critical:true, dice:[]}).amount, 5);
});

test('damage expressions reject executable, malformed and excessive inputs', () => {
  for (const value of ['1d6;alert(1)', '1d6+1d6', '101d6', '1d1001', '0d6', '1d1', '', NaN]) {
    assert.throws(() => damageExpression(value));
  }
  assert.throws(() => rollDamage('1d6', {dice:[7]}));
  assert.throws(() => rollDamage('1d6', {random:() => 1}));
  assert.throws(() => rollAttack(NaN, 10));
});

test('immunity takes precedence and resistance applies only once', () => {
  assert.equal(mitigateDamage(11, 'poison', {immunities:['poison'], resistances:['poison']}).amount, 0);
  assert.equal(mitigateDamage(11, 'piercing', {resistances:['piercing'], nonmagicalPhysicalResistance:true}).amount, 5);
  assert.equal(mitigateDamage(11, 'radiant', {vulnerabilities:['radiant']}).amount, 22);
});

test('magic and silver bypass only the printed physical resistance', () => {
  const traits = {nonmagicalPhysicalResistance:true, silverBypassesPhysicalResistance:true, resistances:['necrotic']};
  assert.equal(mitigateDamage(9, 'slashing', traits).amount, 4);
  assert.equal(mitigateDamage(9, 'slashing', traits, {silvered:true}).amount, 9);
  assert.equal(mitigateDamage(9, 'slashing', {nonmagicalPhysicalResistance:true}, {silvered:true}).amount, 4);
  assert.equal(mitigateDamage(9, 'slashing', traits, {magical:true}).amount, 9);
  assert.equal(mitigateDamage(9, 'necrotic', traits, {magical:true}).amount, 4);
});

test('a printed resistance to all nonmagical attacks stays broader than physical attacks', () => {
  const traits = {nonmagicalAttackResistance:true};
  assert.equal(mitigateDamage(9, 'radiant', traits).amount, 4);
  assert.equal(mitigateDamage(9, 'radiant', traits, {magical:true}).amount, 9);
  assert.equal(mitigateDamage(9, 'radiant', traits, {attack:false}).amount, 9);
  assert.equal(mitigateDamage(9, 'piercing', {nonmagicalPhysicalResistance:true}, {attack:false}).amount, 9);
});

test('nonmagical nonsilvered weapons deal no physical damage to an immune opponent', () => {
  const traits = {nonmagicalNonsilveredWeaponImmunity:true};
  assert.equal(mitigateDamage(9, 'slashing', traits).immune, true);
  assert.equal(mitigateDamage(9, 'slashing', traits, {silvered:true}).amount, 9);
  assert.equal(mitigateDamage(9, 'slashing', traits, {magical:true}).amount, 9);
  assert.equal(mitigateDamage(9, 'slashing', traits, {attack:false}).amount, 9);
});

test('damage and healing respect current maximum HP without changing their inputs', () => {
  const original = {hp:22, maxHp:30};
  assert.deepEqual(applyDamage(original, 30), {hp:0, maxHp:30});
  assert.deepEqual(healDamage(original, 100), {hp:30, maxHp:30});
  const drained = reduceMaximumHp(original, 15);
  assert.deepEqual(drained, {hp:15, maxHp:15, baseMaxHp:30});
  assert.equal(healDamage(drained, 100).hp, 15);
  assert.deepEqual(original, {hp:22, maxHp:30});
  assert.equal(reduceMaximumHp(original, 100).hp, 0);
});

const combatant = (name, extra = {}) => ({name, hp:20, maxHp:20, ac:13,
  abilities:{str:1, dex:2, con:3, int:0, wis:0, cha:0},
  saves:{str:1, dex:2, con:3, int:0, wis:0, cha:0},
  attacks:[{name:'Strike', bonus:4, damage:[{formula:'1d6+2', type:'slashing'}]}], ...extra});
const encounter = profiles => ({name:'Encounter', section:'4', profiles});
const begin = () => startD20Fight(combatant('Player'), encounter([combatant('Enemy')]));
const act = (fight, action) => d20Action(fight, {expectedRevision:fight.revision, ...action});

test('a survival encounter ends successfully after the printed number of rounds', () => {
  const preset = {...encounter([combatant('Pursuer')]), options:{surviveRounds:2}};
  const fight = startD20Fight(combatant('Player'), preset);
  const first = act(fight, {kind:'round'});
  assert.equal(first.status, 'fighting');
  const second = act(first, {kind:'round'});
  assert.equal(second.status, 'win');
  assert.equal(second.groups[0].hp, 20);
  assert.throws(() => act(second, {kind:'round'}), /Stale combat action/);
  assert.throws(() => validateD20Fight({...second, round:1}), /Invalid victory/);
});

test('conditional guards arrive in round three and withdraw when their leader falls', () => {
  const leader = combatant('Leader', {key:'leader',hp:1});
  const guard = combatant('Guard', {key:'guard',count:3});
  const preset = {...encounter([leader]), options:{conditionalArrivals:{leader:'leader',round:3,profile:guard}}};
  const beginGuardFight = () => startD20Fight(combatant('Player'), preset, [], {conditionalArrivals:true});
  assert.equal(startD20Fight(combatant('Player'), preset).groups.length, 1);
  const roundTwo = act(beginGuardFight(), {kind:'round'});
  assert.equal(roundTwo.opponent.profiles.length, 1);
  assert.equal(roundTwo.groups.filter(actor => actor.withdrawn).length, 3);
  const roundThree = act(roundTwo, {kind:'round'});
  assert.equal(roundThree.groups.filter(actor => actor.withdrawn).length, 0);
  const win = act(roundTwo, {kind:'attack',actor:'player',target:'enemy0',attackIndex:0,dice:[19]});
  assert.equal(win.status, 'win');
  assert.ok(win.groups.slice(1).every(actor => actor.withdrawn && actor.arrivalRound == null));
});

test('a source section can give one pre-initiative ranged attack with advantage', () => {
  const preset = {...encounter([combatant('Guard')]), contextRules:{
    manualRangedAttack:true,actionAllowance:{base:1,extraAtLevel:5}},
    options:{entryOpenings:{173:{actor:'player',rangedOnly:true,advantage:true}}}};
  const start = setup => startD20Fight(combatant('Player'),preset,[],setup);
  assert.throws(() => start({sourceEntry:'12'}), /Unknown encounter opening/);
  assert.deepEqual(start({sourceEntry:'173',sourceOpeningResolved:true}).openingAttacks,[]);
  const fight = start({sourceEntry:'173'});
  const strike = {kind:'attack',actor:'player',target:'enemy0',attackIndex:0,distance:20,dice:[2,19]};
  assert.throws(() => act(fight,{kind:'initiative'}), /Resolve the opening attack/);
  assert.throws(() => act(fight,strike), /requires a ranged attack/);
  const after = act(fight,{...strike,rangedAttack:true});
  assert.deepEqual(after.openingAttacks,[]);
  assert.equal(after.events.at(-1).check.mode,'advantage');
  assert.equal(after.player.actionsSpent,undefined);
  assert.equal(act(after,{kind:'initiative'}).events.at(-1).kind,'initiative');
});

test('the first fallen pack member triggers a single group morale save', () => {
  const wolf = combatant('Wolf', {key:'wolf', hp:1, count:3});
  const preset = {...encounter([wolf]), options:{groupMorale:{actor:'wolf',ability:'wis',dc:10}}};
  const strike = (fight,target,random) => d20Action(fight,{
    expectedRevision:fight.revision,kind:'attack',actor:'player',target,attackIndex:0,dice:[19],damageDice:[[4]],
  },random);
  const first = startD20Fight(combatant('Player'),preset);
  const fled = strike(first,'enemy0',()=>0);
  assert.equal(fled.status,'win');
  assert.equal(fled.events.at(-1).effects.at(-1).kind,'groupFlees');
  const stood = strike(first,'enemy0',()=>0.99);
  assert.equal(stood.status,'fighting');
  assert.equal(stood.events.at(-1).effects.at(-1).kind,'groupStands');
  assert.equal(strike(stood,'enemy1',()=>{throw Error('Second morale save');}).status,'fighting');
});

test('a self-sacrificing attack consumes its user even if the target saves', () => {
  const explosion = {name:'Burst',kind:'save',save:{ability:'con',dc:13},halfOnSave:true,
    sacrificesAttacker:true,damage:[{formula:'12',type:'poison'}]};
  const fight = startD20Fight(combatant('Player'),encounter([combatant('Orc',{attacks:[explosion]})]));
  const result = act(fight,{kind:'attack',actor:'enemy0',target:'player',attackIndex:0,saveDice:[20]});
  assert.equal(result.player.hp,14);
  assert.equal(result.groups[0].dead,true);
  assert.equal(result.status,'win');
});

test('a frozen limb persists through a failed save and destroys the attached minion on a successful save', () => {
  const freeze = {name:'Freeze',kind:'save',save:{ability:'str',dc:13},freezeLimb:true,
    damage:[{formula:'1d4-1',type:'cold'}]};
  const minion = combatant('Minion',{attacks:[freeze]});
  const fight = startD20Fight(combatant('Player'),encounter([minion]));
  const attempt = {kind:'attack',actor:'enemy0',target:'player',attackIndex:0,damageDice:[[3]]};
  const attached = act(fight,{...attempt,saveDice:[2]});
  assert.equal(attached.player.hp,18);
  assert.equal(attached.player.conditions[0].frozenBy,'enemy0');
  assert.throws(() => act(attached,attempt), /already attached/);
  const failed = act(attached,{kind:'endTurn',actor:'player',dice:[[2]],frozenLimbDice:[4]});
  assert.equal(failed.player.hp,14);
  const shookOff = act(failed,{kind:'endTurn',actor:'player',dice:[[19]]});
  assert.equal(shookOff.groups[0].dead,true);
  assert.equal(shookOff.player.conditions.length,0);
  assert.equal(shookOff.status,'win');
  assert.equal(act(fight,{...attempt,saveDice:[19]}).groups[0].dead,true);
});

test('recurring minions spawn once per round at the printed party rate and switch sides when the bond breaks', () => {
  const ruler = combatant('Ruler', {key:'ruler'});
  const minion = combatant('Minion', {key:'minion',count:2});
  const preset = {...encounter([ruler,minion]), partySize:3, contextRules:{actionAllowance:{base:1,extraAtLevel:5}},
    options:{recurringEnemies:{leader:'ruler',minion:'minion',rate:1,byPartySize:{3:2},distanceDie:8,bondAttack:0}}};
  let fight = startD20Fight(combatant('Player'), preset, [], {hasSummoningToken:true});
  fight = act(fight,{kind:'startTurn',actor:'enemy1'});
  assert.equal(fight.groups.length, 5);
  assert.ok(fight.events.at(-1).effects.every(event => event.roll >= 1 && event.roll <= 8));
  fight = act(fight,{kind:'startTurn',actor:'enemy2'});
  assert.equal(fight.groups.length, 5);
  assert.throws(() => act(fight,{kind:'breakSummoningBond',actor:'player',outsideSilence:false}), /Cannot break/);
  fight = act(fight,{kind:'breakSummoningBond',actor:'player',outsideSilence:true});
  assert.ok(fight.groups.slice(1).every(actor => actor.friendlyToParty));
  assert.throws(() => act(fight,{kind:'attack',actor:'enemy0',target:'player',attackIndex:0}), /attack is unavailable/);
  assert.throws(() => act(fight,{kind:'attack',actor:'player',target:'enemy0',attackIndex:0}), /unavailable this round/);
  fight = act(fight,{kind:'round'});
  fight = act(fight,{kind:'startTurn',actor:'enemy1'});
  assert.equal(fight.groups.length, 5);
  fight = act(fight,{kind:'attack',actor:'enemy1',target:'enemy0',attackIndex:0,dice:[20],damageDice:[[6,6]]});
  assert.equal(fight.groups[0].hp, 6);
});

test('printed Shield spends one slot to block at least 15 damage and expires on the caster’s next turn', () => {
  const wizard = combatant('Wizard', {
    spellcasting:{spells:{'1':['Shield']},slots:{'1':1}},
    features:{damageShield:{minimumDamage:15,slotLevel:1,ac:20}},
  });
  const player = combatant('Player',{attacks:[
    {name:'Small hit',bonus:4,damage:[{formula:'14',type:'slashing'}]},
    {name:'Heavy hit',bonus:4,damage:[{formula:'15',type:'slashing'}]},
  ]});
  const strike = (fight,attackIndex) => act(fight,{kind:'attack',actor:'player',target:'enemy0',attackIndex,dice:[19]});
  const fight = startD20Fight(player,encounter([wizard]));
  const smallHit = strike(fight,0);
  assert.equal(smallHit.groups[0].hp, 6);
  assert.equal(smallHit.groups[0].spellSlots[1], 1);
  const blocked = strike(fight,1);
  assert.equal(blocked.groups[0].hp, 20);
  assert.equal(blocked.groups[0].spellSlots[1], 0);
  assert.equal(blocked.groups[0].conditions[0].acFloor, 20);
  assert.equal(blocked.events.at(-1).effects[0].kind,'damageShield');
  const afterTurn = act(blocked,{kind:'startTurn',actor:'enemy0'});
  assert.deepEqual(afterTurn.groups[0].conditions,[]);
  assert.equal(strike(afterTurn,1).groups[0].hp,5);
});

test('the Maw rends only after its bite knocks a target prone and withdraws at seven HP', () => {
  const maw = combatant('Maw', {hp:17, maxHp:17, features:{withdrawAtOrBelow:7,
    rendOnKnockdown:{formula:'1d8+4',type:'piercing'}},
  attacks:[{name:'Bite',bonus:5,damage:[{formula:'1d6',type:'piercing'}],
    effects:[{kind:'condition',condition:{name:'prone'},save:{ability:'str',dc:15}}]}]});
  const preset = {...encounter([maw]), options:{previousDamageEntryRequired:true}};
  const fight = startD20Fight(combatant('Player'),preset);
  const attack = {expectedRevision:0,kind:'attack',actor:'enemy0',target:'player',attackIndex:0,
    dice:[17],damageDice:[[3]]};
  const standing = d20Action(fight,{...attack,effectDice:[{save:[17]}]},() => 0);
  assert.equal(standing.player.hp,17);
  const prone = d20Action(fight,{...attack,effectDice:[{save:[3]}]},() => 0);
  assert.equal(prone.player.hp,12);
  assert.ok(prone.events.at(-1).effects.some(event => event.kind==='rendOnKnockdown'));
  const wounded = startD20Fight(combatant('Player'),preset,[],{priorEnemyDamage:10});
  assert.equal(wounded.status,'win');
  assert.equal(wounded.groups[0].hp,7);
  assert.equal(wounded.groups[0].withdrawn,true);
});

test('Second Wind heals once when the fighter starts a valid turn below its threshold', () => {
  const guard = combatant('Guard', {hp:5,maxHp:12,features:{secondWind:{hp:5,formula:'1d10+1'}}});
  const fight = startD20Fight(combatant('Player'),encounter([guard]));
  const start = {kind:'startTurn',actor:'enemy0'};
  const first = act(fight,start);
  assert.ok(first.groups[0].hp > 5);
  assert.equal(first.groups[0].secondWindUsed,true);
  const next = act(first,start);
  assert.equal(next.groups[0].hp,first.groups[0].hp);
});

test('printed initiative bonuses and shared enemy rolls survive optional group doubling', () => {
  const source = {...encounter([combatant('Warrior', {count:2, initiativeBonus:1}), combatant('Mage')]),
    contextRules:{secondPlayerSetup:true}, options:{sharedEnemyInitiative:true, doubleEnemiesWithSecondPlayer:true}};
  const fight = startD20Fight(combatant('Player'), source, [combatant('Second player')], {secondPlayer:true});
  assert.equal(fight.groups.length, 6);
  const next = act(fight, {kind:'initiative', dice:[[17], [15], [8]]});
  assert.deepEqual(next.events.at(-1).order.map(({check}) => check.total), [19, 17, 9, 9, 9, 9, 9, 9]);
});

test('an on-hit poison save halves its own dice and is independent of a critical hit', () => {
  const attacker = combatant('Spider', {attacks:[{name:'Bite', bonus:3, damage:[
    {formula:'1d6+1', type:'piercing'},
    {formula:'2d6', type:'poison', save:{ability:'con', dc:11, halfOnSuccess:true}},
  ]}]});
  const fight = startD20Fight(combatant('Player'), encounter([attacker]));
  const result = act(fight, {kind:'attack', actor:'enemy0', target:'player', attackIndex:0,
    dice:[20], damageDice:[[3, 3], [5, 4]], damageSaveDice:[undefined, [8]]});
  assert.equal(result.player.hp, 9);
  assert.equal(result.events.at(-1).damage[1].save.success, true);
});

test('one poison save controls both half damage and the poisoned condition', () => {
  const dagger = {name:'Poison dagger',bonus:5,damage:[
    {formula:'2',type:'piercing'},
    {formula:'6',type:'poison',save:{ability:'con',dc:15,halfOnSuccess:true}},
  ],effects:[{kind:'condition',condition:{name:'poisoned',remainingTurns:10},damageSaveIndex:1}]};
  const fight=startD20Fight(combatant('Player'),encounter([combatant('Kromm',{attacks:[dagger]})]));
  const attack={kind:'attack',actor:'enemy0',target:'player',attackIndex:0,dice:[18]};
  const saved=act(fight,{...attack,damageSaveDice:[undefined,[12]],effectDice:[{save:[1]}]});
  assert.equal(saved.player.hp,15);
  assert.deepEqual(saved.player.conditions,[]);
  const failed=act(fight,{...attack,damageSaveDice:[undefined,[11]],effectDice:[{save:[20]}]});
  assert.equal(failed.player.hp,12);
  assert.equal(failed.player.conditions[0].name,'poisoned');
});

test('a limited attack spends a use on a miss and uses its printed advantage', () => {
  const attacker = combatant('Knight', {attacks:[{name:'Rage strike', bonus:5, maxUses:2, advantage:true,
    damage:[{formula:'1d8+4', type:'slashing'}]}]});
  let fight = startD20Fight(combatant('Player'), encounter([attacker]));
  const action = {kind:'attack', actor:'enemy0', target:'player', attackIndex:0, dice:[1, 2]};
  fight = act(fight, action);
  fight = act(fight, action);
  assert.equal(fight.player.hp, 20);
  assert.equal(fight.groups[0].attackUses[0], 2);
  assert.throws(() => act(fight, action), /No uses/);
});

test('printed opening damage can end a fight before initiative', () => {
  const source = {...encounter([combatant('Bat')]), options:{startingPlayerDamage:{amount:1, type:'piercing'}}};
  const fight = startD20Fight(combatant('Player', {hp:1}), source);
  assert.equal(fight.player.hp, 0);
  assert.equal(fight.status, 'loss');
  assert.equal(fight.events[0].amount, 1);
});

test('fear aura applies a flat attack penalty and skips the next turn before a retry', () => {
  const source = {...encounter([combatant('Knight')]),
    options:{attackPenaltySave:{ability:'wis', dc:13, amount:1}}};
  let fight = startD20Fight(combatant('Player'), source);
  fight = act(fight, {kind:'encounterAttackPenaltySave', dice:[4]});
  fight = act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0, dice:[9]});
  assert.equal(fight.events.at(-1).check.hit, false);
  fight = act(fight, {kind:'startTurn', actor:'player'});
  assert.throws(() => act(fight, {kind:'encounterAttackPenaltySave', dice:[13]}), /unavailable/);
  fight = act(fight, {kind:'round'});
  fight = act(fight, {kind:'startTurn', actor:'player'});
  fight = act(fight, {kind:'encounterAttackPenaltySave', dice:[13]});
  assert.equal(fight.player.encounterAttackPenalty, undefined);
});

test('only the two-player rule allows a downed character to roll a death save', () => {
  const source = {...encounter([combatant('Enemy')]), contextRules:{secondPlayerSetup:true}};
  const player = combatant('Player', {hp:1});
  const companions = [combatant('Second player')];
  const attack = {kind:'attack', actor:'enemy0', target:'player', attackIndex:0, dice:[18], damageDice:[[3]]};
  const save = {kind:'deathSave', actor:'player', dice:[20]};
  const solo = act(startD20Fight(player, source, companions), attack);
  assert.throws(() => act(solo, save), /unavailable/);
  const paired = act(startD20Fight(player, source, companions, {secondPlayer:true}), attack);
  const failed = act(paired, {...save,dice:[1]});
  assert.equal(failed.player.deathSaves.failures, 2);
  assert.equal(act(failed, save).player.hp, 1);
});

test('a failed or stale action cannot mutate an active fight or its presets', () => {
  const player = combatant('Player'), opponent = encounter([combatant('Enemy')]);
  const fight = startD20Fight(player, opponent), before = structuredClone(fight);
  const next = act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0, dice:[15], damageDice:[[4]]});
  assert.equal(next.groups[0].hp, 14);
  assert.deepEqual(fight, before);
  assert.equal(opponent.profiles[0].hp, 20);
  assert.equal(player.hp, 20);
  assert.throws(() => d20Action(next, {expectedRevision:0, kind:'round'}));
  assert.throws(() => act(next, {kind:'attack', actor:'enemy0', target:'enemy0', attackIndex:0}));
});

test('group presets expand into independent opponents and victory waits for all of them', () => {
  const fight = startD20Fight(combatant('Player'), encounter([combatant('Enemy', {count:2})]));
  let next = act(fight, {kind:'damage', target:'enemy0', amount:20, type:'force', reason:'Resolved spell'});
  assert.equal(next.status, 'fighting');
  assert.equal(next.groups[1].hp, 20);
  next = act(next, {kind:'damage', target:'enemy1', amount:20, type:'force', reason:'Resolved spell'});
  assert.equal(next.status, 'win');
  assert.throws(() => act(next, {kind:'round'}));
});

test('the summoned opponent joins only when its summoner begins a turn', () => {
  const summoner = combatant('Summoner', {key:'summoner'});
  const titan = combatant('Titan', {key:'titan'});
  const preset = {...encounter([summoner, titan]), options:{reinforcement:{summoner:'summoner', arrives:'titan'}}};
  const fight = startD20Fight(combatant('Player'), preset);
  assert.equal(fight.groups[1].awaitingReinforcement, true);
  const initiative = act(fight, {kind:'initiative', dice:[[10], [8]]});
  assert.deepEqual(initiative.events.at(-1).order.map(value => value.key), ['player', 'enemy0']);
  assert.throws(() => act(fight, {kind:'startTurn', actor:'enemy1'}));
  const next = act(fight, {kind:'startTurn', actor:'enemy0'});
  assert.equal(next.groups[1].withdrawn, undefined);
  assert.equal(next.groups[1].hp, 20);
  assert.deepEqual(next.events.at(-1).effects, [{kind:'reinforcement', actor:'enemy1'}]);
  const earlyWin = act(fight, {kind:'damage', target:'enemy0', amount:20, type:'force', reason:'Resolved spell'});
  assert.equal(earlyWin.status, 'win');
});

test('a first-turn summon honors its printed chance and arrival delay', () => {
  const summoner = combatant('Dire Rat Overlord', {key:'overlord'});
  const swarm = combatant('Rat Swarm', {key:'swarm'});
  const preset = {...encounter([summoner, swarm]), options:{
    reinforcement:{summoner:'overlord', arrives:'swarm', chance:60, delayDie:4},
  }};
  const fight = startD20Fight(combatant('Player'), preset);
  const missed = act(fight, {kind:'startTurn', actor:'enemy0', summonRoll:61});
  assert.equal(missed.groups[1].withdrawn, true);
  assert.equal(missed.groups[1].arrivalRound, undefined);
  assert.equal(act(missed, {kind:'damage', target:'enemy0', amount:20, type:'force', reason:'Spell'}).status, 'win');
  const immediate = act(fight, {kind:'startTurn', actor:'enemy0', summonRoll:60, summonDelayRoll:1});
  assert.equal(immediate.groups[1].withdrawn, undefined);
  let delayed = act(fight, {kind:'startTurn', actor:'enemy0', summonRoll:60, summonDelayRoll:3});
  delayed = act(delayed, {kind:'round'});
  assert.equal(delayed.groups[1].withdrawn, true);
  delayed = act(delayed, {kind:'round'});
  assert.equal(delayed.groups[1].withdrawn, undefined);
  assert.deepEqual(delayed.events.at(-1).effects, [{kind:'reinforcement', actor:'enemy1'}]);
});

test('a selected enemy group shares its initiative without sharing the boss roll', () => {
  const boss = combatant('Specter', {key:'specter'});
  const thrall = combatant('Thrall', {key:'thrall', count:2});
  const preset = {...encounter([boss, thrall]), options:{sharedEnemyInitiative:['thrall']}};
  const fight = startD20Fight(combatant('Player'), preset);
  const rolled = act(fight, {kind:'initiative', dice:[[10], [17], [6], [19]]});
  const order = rolled.events.at(-1).order;
  assert.deepEqual(order.map(row => row.key), ['enemy0', 'player', 'enemy1', 'enemy2']);
  assert.deepEqual(order.map(row => row.check.rolls), [[17], [10], [6], [6]]);
});

test('defeating a leader releases dependent enemies with their HP intact', () => {
  const leader = combatant('Specter', {key:'specter'});
  const thralls = combatant('Thrall', {count:2, features:{withdrawWhenLeaderDefeated:'specter'}});
  const fight = startD20Fight(combatant('Player'), encounter([leader, thralls]));
  const next = act(fight, {kind:'damage', target:'enemy0', amount:20, type:'force', reason:'Spell'});
  assert.equal(next.status, 'win');
  assert.deepEqual(next.groups.slice(1).map(({hp, withdrawn}) => [hp, withdrawn]), [[20, true], [20, true]]);
});

test('printed bout thresholds end the fight without reducing actors to zero HP', () => {
  const thug = combatant('Thug', {count:2, features:{withdrawAtOrBelow:5}});
  const preset = {...encounter([thug]), options:{playerDefeatAtOrBelow:5}};
  const fight = startD20Fight(combatant('Player'), preset);
  const hurt = (state, target) => act(state, {kind:'damage', target, amount:15, type:'bludgeoning', reason:'Brawl'});
  const loss = hurt(fight, 'player');
  assert.equal(loss.status, 'loss');
  assert.equal(loss.player.hp, 5);
  const oneDown = hurt(fight, 'enemy0');
  assert.equal(oneDown.status, 'fighting');
  const won = hurt(oneDown, 'enemy1');
  assert.equal(won.status, 'win');
  assert.deepEqual(won.groups.map(actor => actor.hp), [5, 5]);
});

test('a lair charge is gated by the turn roll and boosts only the first follow-up attack', () => {
  const drake = combatant('Stone Drake', {features:{
    combatCharge:{chance:50,dc:17,distance:80,attackBonus:2,acChange:-2},
  }});
  const preset = {...encounter([drake]), contextRules:{actionAllowance:{base:2}}};
  const fight = startD20Fight(combatant('Player'), preset);
  const charge = {kind:'combatCharge',actor:'enemy0',target:'player',distance:80,dice:[19]};
  const quietTurn = act(fight, {kind:'startTurn',actor:'enemy0',chargeRoll:51});
  assert.throws(() => act(quietTurn, charge), /Charge is unavailable/);
  const ready = act(fight, {kind:'startTurn',actor:'enemy0',chargeRoll:50});
  const hitGround = act(ready, {...charge,dice:[1]});
  assert.equal(hitGround.player.conditions.some(item => item.name === 'prone'), true);
  let next = act(ready, charge);
  assert.equal(next.groups[0].conditions.find(item => item.name === 'charging').acBonus, -2);
  assert.throws(() => act(next,charge), /Charge is unavailable/);
  const attack={kind:'attack',actor:'enemy0',target:'player',attackIndex:0,distance:5,dice:[8],damageDice:[[2]]};
  next = act(next, attack);
  assert.equal(next.events.at(-1).check.total,14);
  next = act(next, attack);
  assert.equal(next.events.at(-1).check.total,12);
  next = act(next, {kind:'round'});
  next = act(next, {kind:'startTurn',actor:'enemy0',chargeRoll:51});
  assert.equal(next.groups[0].conditions.some(item => item.name === 'charging'), false);
});

test('the rat disease impairs attacks and grants immunity after a successful start-of-turn save', () => {
  const disease = {name:'diseased',repeatSave:'start',save:{ability:'con',dc:14},attackDisadvantage:true,immuneAfterSave:true};
  let fight = startD20Fight(combatant('Player',{conditions:[disease]}),encounter([combatant('Overlord')]));
  fight = act(fight,{kind:'endTurn',actor:'player',conditionDice:[[20]]});
  assert.equal(fight.player.conditions.length,1);
  fight = act(fight,{kind:'startTurn',actor:'player',conditionDice:[[1]]});
  fight = act(fight,{kind:'attack',actor:'player',target:'enemy0',attackIndex:0,distance:5,dice:[19,1]});
  assert.equal(fight.events.at(-1).check.mode,'disadvantage');
  fight = act(fight,{kind:'round'});
  fight = act(fight,{kind:'startTurn',actor:'player',conditionDice:[[20]]});
  assert.deepEqual(fight.player.conditions,[]);
  assert.ok(fight.player.conditionImmunities.includes('diseased'));
});

test('a grapple opening enables a drain that uses only resisted necrotic damage', () => {
  const combatantWithDrain = combatant('Drainer', {hp:12, attacks:[
    {name:'Tentacle', bonus:5, damage:[{formula:'3', type:'bludgeoning'}]},
    {name:'Drain', bonus:5, requiredTargetConditions:['grappled'], drainDamageType:'necrotic',
      damage:[{formula:'3', type:'piercing'}, {formula:'2d6', type:'necrotic'}]},
  ]});
  const preset = {...encounter([combatantWithDrain]), options:{
    enemyOpeningAttack:true, openingAttackIndex:0, openingPlayerCondition:{name:'grappled'},
  }};
  const hero = combatant('Player', {defenses:{resistances:['necrotic']}});
  const drain = {kind:'attack', actor:'enemy0', target:'player', attackIndex:1, dice:[12], damageDice:[[], [4,4]]};
  assert.throws(() => act(startD20Fight(hero, encounter([combatantWithDrain])), drain));
  const fight = startD20Fight(hero, preset);
  assert.deepEqual(fight.openingAttacks, ['enemy0']);
  assert.throws(() => act(fight, drain));
  const opened = act(fight, {...drain, attackIndex:0, damageDice:[[]]});
  const next = act(opened, drain);
  assert.equal(next.player.hp, 10);
  assert.equal(next.player.maxHp, 16);
  assert.equal(next.groups[0].hp, 16);
});

test('first-turn whirlwind has six rolls, recharges once on 4–6, and grants attack advantage', () => {
  const claw = {name:'Claw', bonus:5, damage:[{formula:'1d4+3', type:'slashing'}]};
  const enemy = combatant('Slasher', {attacks:[claw], features:{multiattack:{count:2},
    martialFury:{firstTurn:true, rechargeAtTurnStart:true, attackAdvantage:true,
      bonusAttacks:4, selection:{die:6, minimum:4}}}});
  const hero = combatant('Player', {hp:100, maxHp:100});
  let fight = startD20Fight(hero, encounter([enemy]));
  fight = act(fight, {kind:'startTurn', actor:'enemy0'});
  const attack = {kind:'attack', actor:'enemy0', target:'player', attackIndex:0, dice:[9,15], damageDice:[[1]]};
  for (let index = 0; index < 6; index++) {
    fight = act(fight, attack);
    assert.equal(fight.events.at(-1).check.mode, 'advantage');
  }
  assert.throws(() => act(fight, attack));
  assert.throws(() => act(fight, {kind:'startTurn', actor:'enemy0'}));
  fight = act(fight, {kind:'round'});
  fight = act(fight, {kind:'startTurn', actor:'enemy0', roll:3});
  assert.equal(fight.groups[0].bonusAttacksPending, 0);
  fight = act(fight, {kind:'round'});
  fight = act(fight, {kind:'startTurn', actor:'enemy0', roll:4});
  assert.equal(fight.groups[0].bonusAttacksPending, 4);
  assert.equal(rollAttack(4, 100, {criticalThreshold:19, dice:[19]}).critical, true);
});

test('companions remain valid targets and one fallen player does not end a party encounter', () => {
  let fight = startD20Fight(combatant('Player'), encounter([combatant('Enemy')]), [combatant('Companion')]);
  fight = act(fight, {kind:'damage', target:'player', amount:100, type:'force', reason:'Resolved spell'});
  assert.equal(fight.status, 'fighting');
  assert.throws(() => act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0}));
  fight = act(fight, {kind:'damage', target:'ally0', amount:100, type:'force', reason:'Resolved spell'});
  assert.equal(fight.status, 'loss');
});

test('hit components apply their own critical dice and defenses', () => {
  const player = combatant('Player', {attacks:[{name:'Mixed damage', bonus:4, damage:[
    {formula:'1d6+2', type:'piercing'}, {formula:'1d6', type:'poison'}]}]});
  const enemy = combatant('Enemy', {defenses:{immunities:['poison'], resistances:['piercing']}});
  const result = act(startD20Fight(player, encounter([enemy])), {kind:'attack', actor:'player', target:'enemy0',
    attackIndex:0, dice:[20], damageDice:[[3, 4], [5, 6]]});
  assert.equal(result.groups[0].hp, 16);
  assert.equal(result.events[0].check.critical, true);
  assert.equal(result.events[0].damage[1].immune, true);
});

test('source-defined criticals double the rolled weapon damage including modifiers', () => {
  const enemy = combatant('Enemy', {defenses:{resistances:['slashing']}});
  const preset = {...encounter([enemy]), contextRules:{weaponDamage:{critical:'double-total', minimumOnHit:1}}};
  const result = act(startD20Fight(combatant('Player'), preset), {kind:'attack', actor:'player',
    target:'enemy0', attackIndex:0, dice:[20], damageDice:[[3]]});
  assert.equal(result.groups[0].hp, 15);
  assert.deepEqual(result.events[0].damage[0].roll.rolls, [3]);
});

test('source-defined minimum weapon damage applies once before defenses', () => {
  const player = combatant('Player', {attacks:[{name:'Strike', bonus:4, damage:[
    {formula:'1d4-3', type:'slashing'}, {formula:'0', type:'cold'}]}]});
  const start = defenses => startD20Fight(player, {...encounter([combatant('Enemy', {defenses})]),
    contextRules:{weaponDamage:{critical:'double-total', minimumOnHit:1}}});
  const attack = {kind:'attack', actor:'player', target:'enemy0', attackIndex:0,
    dice:[15], damageDice:[[1], []]};
  assert.equal(act(start({}), attack).events[0].amount, 1);
  assert.equal(act(start({}), {...attack, dice:[20]}).events[0].amount, 2);
  assert.equal(act(start({immunities:['slashing']}), attack).events[0].amount, 0);
});

test('party-first initiative skips dice and puts surprised players after enemies in the opening round', () => {
  const preset = {...encounter([combatant('Enemy'), combatant('Other enemy')]),
    contextRules:{initiative:'party-first'}};
  const party = [combatant('Companion')];
  const order = fight => act(fight, {kind:'initiative'}).events.at(-1).order.map(entry => entry.key);
  assert.deepEqual(order(startD20Fight(combatant('Player'), preset, party)),
    ['player', 'ally0', 'enemy0', 'enemy1']);
  const ambush = startD20Fight(combatant('Player'), {...preset, options:{protagonistSurprised:true}}, party);
  assert.deepEqual(order(ambush), ['enemy0', 'enemy1', 'player', 'ally0']);
  assert.deepEqual(order(act(ambush, {kind:'round'})), ['player', 'ally0', 'enemy0', 'enemy1']);
  assert.deepEqual(ambush.events, []);
});

test('recoverable opponents at zero HP only die if their next regeneration is blocked', () => {
  const troll = combatant('Troll', {features:{regeneration:{amount:10, blockedBy:['acid','fire'], canRecoverFromZero:true}}});
  const fight = startD20Fight(combatant('Player'), encounter([troll]));
  const hit = type => act(fight, {kind:'damage', target:'enemy0', amount:20, type, reason:'Attack damage'});
  const down = hit('slashing');
  assert.equal(down.status, 'fighting');
  assert.equal(act(down, {kind:'startTurn', actor:'enemy0'}).groups[0].hp, 10);
  const burned = act(hit('fire'), {kind:'startTurn', actor:'enemy0'});
  assert.equal(burned.status, 'win');
  assert.equal(burned.groups[0].dead, true);
});

test('profile thresholds select the printed damage formula and ranged piercing defense', () => {
  const bandits = combatant('Bandits', {hp:12, attacks:[{name:'Swords', bonus:5,
    weakenedAtHp:{below:15, formula:'1d6+3'}, damage:[{formula:'3d6+3', type:'slashing'}]}]});
  const fight = startD20Fight(combatant('Player'), encounter([bandits]));
  const weakHit = act(fight, {kind:'attack', actor:'enemy0', target:'player', attackIndex:0, dice:[17], damageDice:[[4]]});
  assert.equal(weakHit.events.at(-1).amount, 7);
  const defender = {rangedPiercingResistance:true};
  assert.equal(mitigateDamage(11, 'piercing', defender, {ranged:true}).amount, 5);
  assert.equal(mitigateDamage(11, 'piercing', defender).amount, 11);
  assert.equal(mitigateDamage(11, 'untyped', defender, {ranged:true}).amount, 11);
});

test('printed damage rerolls use the second result even if it is still below the threshold', () => {
  const result = rollDamage('1d12+4', {dice:[2], rerollBelow:3, rerollDice:[1]});
  assert.equal(result.amount, 5);
  assert.deepEqual(result.rerolls, [{from:2,to:1}]);
});

test('a printed random attack uses the source die-to-attack table', () => {
  const attacks = [0, 1, 2].map(i => ({name:'Attack '+i, bonus:1, damage:[]}));
  const demon = combatant('Demon', {attacks, features:{randomAttack:{sides:6, indices:[0,0,1,1,2,2]}}});
  const fight = startD20Fight(combatant('Player'), encounter([demon]));
  const choose = roll => act(fight, {kind:'selectAttack', actor:'enemy0', target:'player', roll}).events.at(-1).selection;
  assert.deepEqual(choose(1), {attackIndex:0,roll:1});
  assert.deepEqual(choose(4), {attackIndex:1,roll:4});
  assert.deepEqual(choose(6), {attackIndex:2,roll:6});
});

test('printed retreat reacts only within reach and can be stopped by a hit', () => {
  const enemy = combatant('Enemy', {features:{retreatAttacks:{indices:[0,0],stopOnHit:true}}});
  const start = options => startD20Fight(combatant('Player'), {...encounter([enemy]),
    contextRules:{retreat:'opportunity'}, options});
  const retreat = {kind:'flee',actor:'player',target:'enemy0'};
  assert.equal(act(start(), retreat).status, 'fled');
  const initial = start();
  const stopped = d20Action(initial, {...retreat, withinOpportunityReach:true, expectedRevision:0}, () => 0.70);
  assert.equal(stopped.status, 'fighting');
  assert.equal(stopped.events.filter(event => event.kind==='attack').length, 2);
  assert.equal(stopped.revision, 1);
  assert.throws(() => act(start({noRetreat:true}), retreat));
});

test('a forced parting strike reports the printed item loss without dealing HP damage', () => {
  const thief = combatant('Thief', {attacks:[{name:'Parting Strike',bonus:4,damage:[]}],
    features:{retreatAttacks:{indices:[0],forced:true,itemLostOnHit:true}}});
  const fight = startD20Fight(combatant('Player'), {...encounter([thief]),contextRules:{retreat:'opportunity'}});
  const result = d20Action(fight, {kind:'flee',expectedRevision:0}, () => 0.97);
  assert.equal(result.status, 'fled');
  assert.equal(result.player.hp, 20);
  assert.equal(result.events.at(-1).itemLost, true);
});

test('printed item casting requires a free hand and spends one use and one action', () => {
  const player = combatant('Player', {level:5,itemSpells:[
    {spell:'Fireball',source:'book',remaining:1}, {spell:'Shield',source:'scroll',remaining:2},
  ]});
  const preset = {...encounter([combatant('Enemy')]),contextRules:{
    actionAllowance:{base:1,extraAtLevel:5},spellSource:'items',
  }};
  const first = startD20Fight(player, preset);
  const cast = {kind:'cast',actor:'player',itemIndex:0,freeHand:true};
  assert.throws(() => act(first,{...cast,freeHand:false}));
  const started = act(first,cast);
  assert.equal(started.player.itemSpells[0].remaining,0);
  const cancelled = act(started,{kind:'cancelCast',actor:'player',note:'Canceled',results:[]});
  assert.equal(cancelled.player.itemSpells[0].remaining,1);
  assert.equal(cancelled.player.actionsSpent,0);
  const resolved = act(started,{kind:'resolveCast',actor:'player',note:'Resolved',results:[]});
  assert.throws(() => act(resolved,cast));
  const second = act(resolved,{...cast,itemIndex:1});
  assert.equal(second.player.itemSpells[1].remaining,1);
  const finished = act(second,{kind:'resolveCast',actor:'player',note:'Resolved',results:[]});
  assert.throws(() => act(finished,{...cast,itemIndex:1}));
  assert.equal(act(act(finished,{kind:'round'}),{...cast,itemIndex:1}).player.itemSpells[1].remaining,0);
});

test('a potion and a gear change consume the same printed turn allowance as attacks', () => {
  const preset = {...encounter([combatant('Enemy')]),contextRules:{
    actionAllowance:{base:1,extraAtLevel:5},abilityDcDefault:15,
  }};
  const fight = startD20Fight(combatant('Player',{hp:10,level:4}),preset);
  const healed = act(fight,{kind:'combatItem',actor:'player',source:'potion',note:'Healing potion',formula:'1d4+2',damageDice:[3]});
  assert.equal(healed.player.hp,15);
  const gear = {kind:'combatItem',actor:'player',source:'equipment',note:'Shield',armorClass:15};
  assert.throws(() => act(healed,gear));
  const next = act(act(healed,{kind:'round'}),gear);
  assert.equal(next.player.ac,15);
  assert.equal(act(next,{kind:'check',actor:'player',ability:'dex',dice:[13]}).events.at(-1).check.success,true);
});

test('the printed surrender offer stops a lethal blow at one HP and only occurs once', () => {
  const king = combatant('King', {features:{offerSurrenderBelow:25}});
  const start = startD20Fight(combatant('Player',{hp:30,maxHp:30}),encounter([king]));
  const damage = {kind:'damage',target:'player',amount:50,type:'force',reason:'Attack damage'};
  const offer = act(start,damage);
  assert.equal(offer.player.hp,1);
  assert.equal(offer.surrenderOffer,'offered');
  assert.throws(() => act(offer,damage));
  assert.equal(act(offer,{kind:'acceptSurrender'}).surrenderOffer,'accepted');
  assert.equal(act(act(offer,{kind:'refuseSurrender'}),damage).status,'loss');
});

test('an opponent that withdraws at the printed threshold preserves the remaining HP', () => {
  const enemy = combatant('Enemy',{features:{withdrawAtOrBelow:10}});
  const fight = startD20Fight(combatant('Player'),encounter([enemy]));
  const result = act(fight,{kind:'damage',target:'enemy0',amount:10,type:'slashing',reason:'Attack damage'});
  assert.equal(result.groups[0].hp,10);
  assert.equal(result.groups[0].withdrawn,true);
  assert.equal(result.status,'win');
});

test('a source form changes before the first attack is resolved and leaves when its turn ends', () => {
  const raven = combatant('Warlock',{hp:50,maxHp:50,features:{
    formOnFirstAttack:{name:'Raven',hp:32,withdrawAfterTurn:true},
  }});
  const fight = startD20Fight(combatant('Player'),encounter([raven]));
  const result = act(fight,{kind:'attack',actor:'player',target:'enemy0',attackIndex:0,dice:[15],damageDice:[[1]]});
  assert.equal(result.groups[0].name,'Raven');
  assert.equal(result.groups[0].hp,29);
  assert.equal(result.events.at(-1).effects[0].kind,'attackedForm');
  const afterTurn = act(result,{kind:'endTurn',actor:'enemy0'});
  assert.equal(afterTurn.status,'win');
  assert.equal(afterTurn.groups[0].hp,29);
});

test('only a printed asset combination can defeat the selected group and the log shows half XP', () => {
  const defender = combatant('Defender',{experience:1800,features:{
    defeatingAssets:[{id:'dual',label:'Demolition charges and suppressive fire'}],
  }});
  const fight = startD20Fight(combatant('Player'),encounter([defender,combatant('Other')]));
  const action = {kind:'encounterAsset',target:'enemy0',asset:'dual'};
  assert.throws(() => act(fight,{...action,asset:'single'}));
  const next = act(fight,action);
  assert.equal(next.status,'fighting');
  assert.equal(next.groups[0].withdrawn,true);
  assert.equal(next.groups[1].hp,20);
  assert.equal(next.events.at(-1).gamebookXp,900);
  assert.throws(() => act(next,action));
});

test('printed attack schedules support openings, repeating rounds, cooldowns and health thresholds', () => {
  const attacks = ['Fist','Arquebus','Berserk Fist'].map(name => ({name,bonus:0,damage:[]}));
  const enemy = combatant('Golem',{hp:15,attacks,features:{attackPlan:{
    firstRounds:[[1]],regular:[0],recurring:{firstRound:4,every:3,attacks:[1]},lowHp:{below:20,attacks:[2]},
  }}});
  const rules = {actionAllowance:{base:1,extraAtLevel:5}};
  let fight = startD20Fight(combatant('Player'),{...encounter([enemy]),contextRules:rules});
  const attack = (current,attackIndex) => act(current,{kind:'attack',actor:'enemy0',target:'player',attackIndex,dice:[15]});
  assert.throws(() => attack(fight,0));
  fight = attack(fight,1);
  assert.throws(() => attack(fight,2));
  fight = act(fight,{kind:'round'});
  assert.throws(() => attack(fight,1));
  fight = attack(attack(fight,0),2);
  fight = act(act(fight,{kind:'round'}),{kind:'round'});
  assert.equal(attack(fight,1).events.at(-1).attack,'Arquebus');
});

test('maximum-HP loss can kill without making the terminal save invalid', () => {
  const result = act(begin(), {kind:'maximumHp', target:'player', amount:30, reason:'Life drain'});
  assert.equal(result.status, 'loss');
  assert.equal(result.player.hp, 0);
  assert.equal(result.player.maxHp, 0);
  assert.equal(result.player.baseMaxHp, 20);
  assert.equal(validateD20Fight(result), result);
});

test('printed ability modifiers and separate saving throw bonuses stay intact', () => {
  const actor = combatant('Printed inconsistency'); actor.abilities.int = -1; actor.saves.int = 3;
  let fight = startD20Fight(actor, encounter([combatant('Enemy')]));
  fight = act(fight, {kind:'check', actor:'player', ability:'int', dc:14, dice:[14]});
  assert.equal(fight.events.at(-1).check.total, 13);
  fight = act(fight, {kind:'save', actor:'player', ability:'int', dc:14, dice:[14]});
  assert.equal(fight.events.at(-1).check.total, 17);
});

test('terminal flags cannot invent victory or defeat in a saved encounter', () => {
  const fight = begin();
  assert.throws(() => validateD20Fight({...fight, status:'win', phase:'complete'}));
  assert.throws(() => validateD20Fight({...fight, status:'loss', phase:'complete'}));
  assert.throws(() => startD20Fight(combatant('Player'), encounter([combatant('Enemy', {count:31})])));
  assert.throws(() => act(fight, {kind:'damage', target:'player', amount:NaN, type:'force', reason:'Invalid'}));
});

test('undead fortitude uses damage taken and is bypassed by radiant damage or a critical hit', () => {
  const beginZombie = () => startD20Fight(combatant('Player'), encounter([
    combatant('Zombie', {hp:5, features:{undeadFortitude:{dcBase:5}}})]));
  const damage = {kind:'damage', target:'enemy0', amount:5, type:'slashing', reason:'Strike'};
  const saved = act(beginZombie(), {...damage, featureDice:{fortitude:[7]}});
  assert.equal(saved.groups[0].hp, 1);
  assert.equal(saved.events.at(-1).effects[0].dc, 10);
  assert.equal(act(beginZombie(), {...damage, featureDice:{fortitude:[6]}}).status, 'win');
  assert.equal(act(beginZombie(), {...damage, type:'radiant', featureDice:{fortitude:[20]}}).status, 'win');
  assert.equal(act(beginZombie(), {...damage, critical:true, featureDice:{fortitude:[20]}}).status, 'win');
});

test('life drain reduces maximum HP only when the separate saving throw fails', () => {
  const enemy = combatant('Drainer');
  enemy.attacks[0].effects = [{kind:'maximumHpDrain', save:{ability:'con', dc:10}}];
  const beginDrain = () => startD20Fight(combatant('Player'), encounter([enemy]));
  const attack = {kind:'attack', actor:'enemy0', target:'player', attackIndex:0, dice:[15], damageDice:[[3]]};
  const failed = act(beginDrain(), {...attack, effectDice:[{save:[1]}]});
  assert.equal(failed.player.hp, 15); assert.equal(failed.player.maxHp, 15);
  const saved = act(beginDrain(), {...attack, effectDice:[{save:[20]}]});
  assert.equal(saved.player.hp, 15); assert.equal(saved.player.maxHp, 20);
});

test('Strength drain persists and updates only explicitly Strength-based attacks', () => {
  const player = combatant('Player', {abilityScores:{str:15}});
  player.attacks[0].ability = 'str'; player.attacks[0].damage[0].ability = 'str';
  const enemy = combatant('Shadow'); enemy.attacks[0].effects = [{kind:'strengthDrain', formula:'1d4'}];
  const result = act(startD20Fight(player, encounter([enemy])), {kind:'attack', actor:'enemy0', target:'player',
    attackIndex:0, dice:[15], damageDice:[[1]], effectDice:[{damage:[4]}]});
  assert.equal(result.player.abilityScores.str, 11);
  assert.equal(result.player.abilities.str, -1);
  assert.equal(result.player.attacks[0].bonus, 2);
  assert.equal(result.player.attacks[0].damage[0].formula, '1d6+0');
  assert.equal(result.player.abilities.dex, 2);
  assert.equal(player.abilityScores.str, 15);
});

test('Strength zero kills and a missing Strength input cannot partially commit the attack', () => {
  const enemy = combatant('Shadow'); enemy.attacks[0].effects = [{kind:'strengthDrain', formula:'1d4'}];
  const attack = {kind:'attack', actor:'enemy0', target:'player', attackIndex:0, dice:[15], damageDice:[[1]], effectDice:[{damage:[4]}]};
  const missing = startD20Fight(combatant('Player'), encounter([enemy]));
  assert.throws(() => act(missing, attack)); assert.equal(missing.player.hp, 20);
  const result = act(startD20Fight(combatant('Player', {abilityScores:{str:3}}), encounter([enemy])), attack);
  assert.equal(result.status, 'loss'); assert.equal(result.player.abilityScores.str, 0);
});

test('ghoul tag exceptions and condition immunities prevent paralysis', () => {
  const enemy = combatant('Ghoul'); enemy.attacks[0].effects = [{kind:'condition', skipTags:['elf', 'undead'],
    save:{ability:'con', dc:10}, repeatSave:true, condition:{name:'paralyzed', remainingTurns:10}}];
  const attack = {kind:'attack', actor:'enemy0', target:'player', attackIndex:0, dice:[15], damageDice:[[1]], effectDice:[{save:[1]}]};
  for (const extra of [{tags:['elf']}, {tags:['undead']}, {conditionImmunities:['paralyzed']}]) {
    const result = act(startD20Fight(combatant('Player', extra), encounter([enemy])), attack);
    assert.equal(result.player.conditions.length, 0);
  }
  const result = act(startD20Fight(combatant('Player'), encounter([enemy])), attack);
  assert.equal(result.player.conditions[0].repeatSave, true);
  assert.equal(result.player.conditions[0].remainingTurns, 10);
});

test('paralysis blocks actions, fails physical saves, and causes nearby critical hits', () => {
  const player = combatant('Player', {conditions:[{name:'paralyzed', remainingTurns:2}]});
  const fight = startD20Fight(player, encounter([combatant('Enemy')]));
  assert.throws(() => act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0}));
  const save = act(fight, {kind:'save', actor:'player', ability:'dex', dc:10});
  assert.equal(save.events.at(-1).check.automaticFailure, true);
  const hit = act(fight, {kind:'attack', actor:'enemy0', target:'player', attackIndex:0,
    distance:5, dice:[10, 15], damageDice:[[2, 3]]});
  assert.equal(hit.events.at(-1).check.critical, true); assert.equal(hit.player.hp, 13);
  assert.throws(() => act(fight, {kind:'attack', actor:'enemy0', target:'player', attackIndex:0}));
});

test('repeat saves end a condition early or it expires after its printed duration', () => {
  const beginCondition = () => startD20Fight(combatant('Player', {conditions:[{name:'paralyzed', remainingTurns:2,
    save:{ability:'con', dc:14}, repeatSave:true}]}), encounter([combatant('Enemy')]));
  const saved = act(beginCondition(), {kind:'endTurn', actor:'player', dice:[[20]]});
  assert.equal(saved.player.conditions.length, 0);
  let expired = act(beginCondition(), {kind:'endTurn', actor:'player', dice:[[1]]});
  assert.equal(expired.player.conditions[0].remainingTurns, 1);
  expired = act(expired, {kind:'endTurn', actor:'player', dice:[[1]]});
  assert.equal(expired.player.conditions.length, 0);
});

test('restrained and custom confusion apply their own save disadvantages', () => {
  for (const condition of ['restrained', 'confused']) {
    const fight = startD20Fight(combatant('Player', {conditions:[{name:condition}]}), encounter([combatant('Enemy')]));
    const saved = act(fight, {kind:'save', actor:'player', ability:'dex', dc:10, dice:[4, 18]});
    assert.equal(saved.events.at(-1).check.total, 6);
  }
});

test('magic resistance applies to magical saves, while a normal save stays a single roll', () => {
  const fight = startD20Fight(combatant('Player', {magicResistance:true}), encounter([combatant('Enemy')]));
  const magical = act(fight, {kind:'save', actor:'player', ability:'con', dc:15, magical:true, dice:[1, 20]});
  assert.equal(magical.events.at(-1).check.success, true);
  const ordinary = act(fight, {kind:'save', actor:'player', ability:'con', dc:15, dice:[1]});
  assert.equal(ordinary.events.at(-1).check.success, false);
});

test('concentration retains the printed minimum rather than imposing a different book rule', () => {
  let fight = startD20Fight(combatant('Player'), encounter([combatant('Caster', {conditions:[{name:'blurred', concentrationMinimum:0}]})]));
  fight = act(fight, {kind:'damage', target:'enemy0', amount:4, type:'force', reason:'Spell', featureDice:{concentration:[[1]]}});
  assert.equal(fight.groups[0].conditions.length, 1);
  assert.equal(fight.events.at(-1).effects[0].dc, 2);
  fight = act(fight, {kind:'damage', target:'enemy0', amount:10, type:'force', reason:'Spell', featureDice:{concentration:[[1]]}});
  assert.equal(fight.groups[0].conditions.length, 0);
});

test('a save-based ray rolls only one initial save and retains its repeat save', () => {
  const ray = {name:'Paralyzing ray', kind:'save', magical:true, save:{ability:'con', dc:14}, damage:[], effects:[{
    kind:'condition', save:{ability:'con', dc:14}, initialSaveAlreadyResolved:true, repeatSave:true,
    condition:{name:'paralyzed', remainingTurns:2}}]};
  const beginRay = () => startD20Fight(combatant('Player'), encounter([combatant('Ray user', {attacks:[ray]})]));
  const result = d20Action(beginRay(), {expectedRevision:0, kind:'attack', actor:'enemy0', target:'player',
    attackIndex:0, saveDice:[1]}, () => { throw Error('Unexpected second saving throw'); });
  assert.equal(result.player.conditions[0].remainingTurns, 2);
  assert.equal(result.player.conditions[0].repeatSave, true);
  assert.equal(result.player.conditions[0].magical, true);
  const saved = act(beginRay(), {kind:'attack', actor:'enemy0', target:'player', attackIndex:0, saveDice:[20]});
  assert.equal(saved.player.conditions.length, 0);
});

test('a successful half-damage save is applied before resistance and never becomes a critical hit', () => {
  const ray = {name:'Drain ray', kind:'save', save:{ability:'con', dc:14}, halfOnSave:true,
    damage:[{formula:'3d6', type:'necrotic'}]};
  const player = combatant('Player', {defenses:{resistances:['necrotic']}});
  const result = act(startD20Fight(player, encounter([combatant('Ray user', {attacks:[ray]})])), {
    kind:'attack', actor:'enemy0', target:'player', attackIndex:0, saveDice:[20], damageDice:[[3, 3, 3]]});
  assert.equal(result.player.hp, 18);
  assert.equal(result.events.at(-1).check.critical, false);
  assert.equal(result.events.at(-1).save.success, true);
});

test('a successful save can avoid a ray completely without rolling damage', () => {
  const ray = {name:'Destructive ray', kind:'save', save:{ability:'dex', dc:14},
    damage:[{formula:'10d8', type:'force'}]};
  const result = d20Action(startD20Fight(combatant('Player'), encounter([combatant('Ray user', {attacks:[ray]})])), {
    expectedRevision:0, kind:'attack', actor:'enemy0', target:'player', attackIndex:0, saveDice:[20]},
  () => { throw Error('Unnecessary damage roll'); });
  assert.equal(result.player.hp, 20);
});

const casting = () => ({spells:{'0':['Light'], '1':['Shield'], '3':['Bolt']}, slots:{'1':1, '3':2}});
const beginCaster = (count = 1) => startD20Fight(combatant('Player', {spellcasting:casting()}),
  encounter([combatant('Enemy', {count})]));

test('casting spends one prepared slot and blocks other actions until resolution', () => {
  const fight = beginCaster();
  const cast = act(fight, {kind:'cast', actor:'player', spell:'Shield', level:1});
  assert.equal(cast.player.spellSlots['1'], 0);
  assert.equal(cast.player.pendingCast.spell, 'Shield');
  assert.equal(fight.player.spellSlots['1'], 1);
  assert.throws(() => act(cast, {kind:'cast', actor:'player', spell:'Shield', level:1}));
  assert.throws(() => act(cast, {kind:'damage', target:'enemy0', type:'force', amount:20, reason:'Spell'}));
  assert.throws(() => act(cast, {kind:'round'}));
});

test('spell resolution applies all targets atomically and cannot refund an applied spell', () => {
  const cast = act(beginCaster(2), {kind:'cast', actor:'player', spell:'Bolt', level:3});
  const results = ['enemy0', 'enemy1'].map(target => ({kind:'damage', target, type:'lightning', amount:20, magical:true, reason:'Resolved bolt'}));
  const result = act(cast, {kind:'resolveCast', actor:'player', note:'Spell targets resolved', results});
  assert.equal(result.status, 'win'); assert.equal(result.player.pendingCast, undefined);
  assert.equal(result.player.spellSlots['3'], 1);
  assert.throws(() => act(result, {kind:'cancelCast', actor:'player', note:'Refund', results:[]}));
  assert.equal(cast.groups[0].hp, 20);
  assert.throws(() => act(cast, {kind:'resolveCast', actor:'player', note:'Invalid resolution',
    results:[results[0], {...results[1], amount:NaN}]}));
  assert.equal(cast.groups[0].hp, 20); assert.ok(cast.player.pendingCast);
});

test('cancelling an unresolved spell returns only its own slot', () => {
  const cast = act(beginCaster(), {kind:'cast', actor:'player', spell:'Shield', level:1});
  const result = act(cast, {kind:'cancelCast', actor:'player', note:'Changed decision before resolving', results:[]});
  assert.equal(result.player.spellSlots['1'], 1); assert.equal(result.player.spellSlots['3'], 2);
  assert.equal(result.player.pendingCast, undefined);
  assert.throws(() => act(result, {kind:'cancelCast', actor:'player', note:'Second refund', results:[]}));
});

test('prepared levels, cantrips, and saved slots are validated without refilling missing values', () => {
  assert.throws(() => act(beginCaster(), {kind:'cast', actor:'player', spell:'Unknown', level:1}));
  assert.throws(() => act(beginCaster(), {kind:'cast', actor:'player', spell:'Bolt', level:1}));
  assert.throws(() => act(beginCaster(), {kind:'cast', actor:'player', spell:'Light', level:1}));
  let light = act(beginCaster(), {kind:'cast', actor:'player', spell:'Light', level:0});
  light = act(light, {kind:'resolveCast', actor:'player', note:'Utility effect resolved', results:[]});
  assert.deepEqual(light.player.spellSlots, {'1':1, '3':2});
  const bad = beginCaster(); bad.player.spellSlots = {};
  assert.throws(() => validateD20Fight(bad));
});

const webCondition = () => ({name:'restrained', escape:{ability:'str', dc:14},
  web:{ac:10, hp:5, defenses:{immunities:['bludgeoning', 'poison', 'psychic'], vulnerabilities:['fire']}}});

test('web escape uses a Strength check and preserves the web after a failed attempt', () => {
  const fight = startD20Fight(combatant('Player', {conditions:[webCondition()]}), encounter([combatant('Enemy')]));
  const failed = act(fight, {kind:'escape', actor:'player', index:0, dice:[1]});
  assert.equal(failed.player.conditions[0].web.hp, 5);
  const escaped = act(failed, {kind:'escape', actor:'player', index:0, dice:[20]});
  assert.equal(escaped.player.conditions.length, 0);
  assert.equal(escaped.player.hp, 20);
});

test('destroying web applies its own defenses without hurting the trapped combatant', () => {
  let fight = startD20Fight(combatant('Player', {conditions:[webCondition()]}), encounter([combatant('Enemy')]));
  fight = act(fight, {kind:'webDamage', target:'player', index:0, amount:20, type:'bludgeoning'});
  assert.equal(fight.player.conditions[0].web.hp, 5);
  fight = act(fight, {kind:'webDamage', target:'player', index:0, amount:3, type:'fire'});
  assert.equal(fight.player.conditions.length, 0); assert.equal(fight.player.hp, 20);
});

test('a named skill escape requires its actual skill bonus', () => {
  const condition = {name:'quicksand', escape:{ability:'str', skill:'athletics', dc:14}};
  const missing = startD20Fight(combatant('Player', {conditions:[condition]}), encounter([combatant('Enemy')]));
  assert.throws(() => act(missing, {kind:'escape', actor:'player', index:0, dice:[10]}));
  const skilled = startD20Fight(combatant('Player', {conditions:[condition], skillBonuses:{athletics:5}}), encounter([combatant('Enemy')]));
  assert.equal(act(skilled, {kind:'escape', actor:'player', index:0, dice:[10]}).player.conditions.length, 0);
});

test('invisibility rolls only while visible and ends when its owner attacks', () => {
  const enemy = combatant('Wisp', {features:{invisibilityRoll:{die:6, minimum:6}, invisibilityEndsOnAttack:true}});
  let fight = startD20Fight(combatant('Player'), encounter([enemy]));
  fight = act(fight, {kind:'startTurn', actor:'enemy0', roll:6});
  assert.equal(fight.groups[0].conditions[0].name, 'invisible');
  const again = d20Action(fight, {kind:'startTurn', actor:'enemy0', expectedRevision:fight.revision},
    () => { throw Error('Already invisible'); });
  assert.equal(again.groups[0].conditions.length, 1);
  fight = act(again, {kind:'attack', actor:'enemy0', target:'player', attackIndex:0, dice:[15, 16], damageDice:[[1]]});
  assert.equal(fight.groups[0].conditions.length, 0);
});

test('martial fury grants one bonus attack and its vulnerability lasts until the next turn', () => {
  const enemy = combatant('Warrior', {features:{martialFury:{firstTurn:true, bonusAttacks:1, selection:{die:6, minimum:5}}}});
  let fight = startD20Fight(combatant('Player'), encounter([enemy]));
  fight = act(fight, {kind:'startTurn', actor:'enemy0'});
  const attack = {kind:'attack', actor:'enemy0', target:'player', attackIndex:0, dice:[15], damageDice:[[1]]};
  fight = act(fight, attack); assert.equal(fight.groups[0].bonusAttacksPending, 1);
  fight = act(fight, attack); assert.equal(fight.groups[0].bonusAttacksPending, 0);
  assert.throws(() => act(fight, attack));
  fight = act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0, dice:[1, 15], damageDice:[[1]]});
  assert.equal(fight.events.at(-1).check.mode, 'advantage');
  fight = act(fight, {kind:'startTurn', actor:'enemy0'});
  assert.equal(fight.groups[0].martialFuryActive, false);
});

test('weighted ray selection bypasses the melee die when the target is out of reach', () => {
  const enemy = combatant('Ray user', {features:{attackSelection:{die:6, biteMaximum:3, meleeReach:5,
    meleeIndex:0, raysDie:2, rayIndices:[1, 2]}}});
  enemy.attacks.push({...enemy.attacks[0], name:'Ray one'}, {...enemy.attacks[0], name:'Ray two'});
  const fight = startD20Fight(combatant('Player'), encounter([enemy]));
  assert.equal(act(fight, {kind:'selectAttack', actor:'enemy0', target:'player', distance:5, roll:3}).events.at(-1).selection.attackIndex, 0);
  assert.equal(act(fight, {kind:'selectAttack', actor:'enemy0', target:'player', distance:5, roll:4, rayRoll:2}).events.at(-1).selection.attackIndex, 2);
  const ranged = d20Action(fight, {expectedRevision:0, kind:'selectAttack', actor:'enemy0', target:'player', distance:20, rayRoll:1},
    () => { throw Error('Melee selector must be skipped'); });
  assert.equal(ranged.events.at(-1).selection.attackIndex, 1);
});

test('printed ranges are required and long range imposes disadvantage', () => {
  const player = combatant('Player'); player.attacks[0].range = 30; player.attacks[0].longRange = 60;
  const fight = startD20Fight(player, encounter([combatant('Enemy')]));
  assert.throws(() => act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0}));
  assert.throws(() => act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0, distance:61}));
  const hit = act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0, distance:40, dice:[15, 16], damageDice:[[1]]});
  assert.equal(hit.events.at(-1).check.mode, 'disadvantage');
});

test('each printed opening attack resolves once before initiative or the player attack', () => {
  let fight = startD20Fight(combatant('Player'), {...encounter([combatant('Enemy', {count:2})]),
    options:{quicksand:true, enemyOpeningAttack:true}, contextRules:{quicksand:{ability:'str', skill:'athletics', dc:14}}});
  assert.deepEqual(fight.openingAttacks, ['enemy0', 'enemy1']);
  assert.throws(() => act(fight, {kind:'initiative'}));
  assert.throws(() => act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0}));
  const attack = {kind:'attack', target:'player', attackIndex:0, dice:[15, 16], damageDice:[[1]]};
  fight = act(fight, {...attack, actor:'enemy0'});
  assert.deepEqual(fight.openingAttacks, ['enemy1']);
  assert.throws(() => act(fight, {...attack, actor:'enemy0'}));
  fight = act(fight, {...attack, actor:'enemy1'});
  assert.deepEqual(fight.openingAttacks, []);
  assert.equal(act(fight, {kind:'initiative', dice:[[10], [5], [4]]}).events.at(-1).order.length, 3);
});

test('an ambush opening depends on the player-supplied failed save, not an invented story roll', () => {
  const source = {...encounter([combatant('Enemy')]), options:{enemyOpeningAttackIfFailedDexteritySave:true}};
  assert.deepEqual(startD20Fight(combatant('Player'), source, [], {failedDexteritySave:false}).openingAttacks, []);
  assert.deepEqual(startD20Fight(combatant('Player'), source, [], {failedDexteritySave:true}).openingAttacks, ['enemy0']);
  const ready = {...encounter([combatant('Enemy')]), options:{readyAttack:true}};
  assert.deepEqual(startD20Fight(combatant('Player'), ready).openingAttacks, ['player']);
  assert.deepEqual(startD20Fight(combatant('Player'), ready, [], {readiedAttack:false}).openingAttacks, []);
});

test('a combat boon offers three optional advantaged attacks and resets for another encounter', () => {
  let fight = startD20Fight(combatant('Player'), {...encounter([combatant('Enemy')]), options:{advantagedAttacks:3}});
  for (let i=0; i<3; i++) fight = act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0,
    useAdvantageCharge:true, dice:[1, 1]});
  assert.equal(fight.player.encounterAdvantageCharges, 0);
  assert.throws(() => act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0, useAdvantageCharge:true}));
  assert.equal(startD20Fight({...fight.player, encounterAdvantageCharges:3}, encounter([combatant('Enemy')])).player.encounterAdvantageCharges, 0);
});

const arena = () => ({goreRoll:{sides:20, above:12}, goreSave:{ability:'dex', dc:12},
  goreDamage:{amount:1, type:'necrotic'}, nextAttackDisadvantageOnFailedSave:true});

test('arena gore checks once per round and penalizes only the next attack', () => {
  let fight = startD20Fight(combatant('Player'), {...encounter([combatant('Enemy')]), options:{arenaGore:true}, contextRules:{arena:arena()}});
  fight = act(fight, {kind:'arenaGore', actor:'player', roll:13, dice:[1]});
  assert.equal(fight.player.hp, 19); assert.equal(fight.player.nextAttackDisadvantage, true);
  assert.throws(() => act(fight, {kind:'arenaGore', actor:'player', roll:20, dice:[1]}));
  fight = act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0, dice:[1, 15]});
  assert.equal(fight.events.at(-1).check.mode, 'disadvantage'); assert.equal(fight.player.nextAttackDisadvantage, false);
  fight = act(fight, {kind:'round'});
  fight = act(fight, {kind:'arenaGore', actor:'player', roll:12});
  assert.equal(fight.player.hp, 19);
});

test('incapacitation does not prevent a passive arena hazard from landing', () => {
  const fight = startD20Fight(combatant('Player', {conditions:[{name:'paralyzed'}]}), {
    ...encounter([combatant('Enemy')]), options:{arenaGore:true}, contextRules:{arena:arena()}});
  const result = act(fight, {kind:'arenaGore', actor:'player', roll:20});
  assert.equal(result.player.hp, 19); assert.equal(result.events.at(-1).check.automaticFailure, true);
});

test('bone-floor checks reduce combat movement, spare the owner, and reset next turn', () => {
  const enemy = combatant('Naga', {features:{boneFloor:{check:{ability:'dex', dc:15}, movementLoss:10, immuneToOwnFloor:true}}});
  let fight = startD20Fight(combatant('Player'), encounter([enemy]));
  fight = act(fight, {kind:'boneFloor', actor:'player', dice:[1]});
  fight = act(fight, {kind:'boneFloor', actor:'player', dice:[1]});
  assert.equal(fight.player.movementLostThisTurn, 20);
  assert.throws(() => act(fight, {kind:'boneFloor', actor:'enemy0'}));
  fight = act(fight, {kind:'startTurn', actor:'player'});
  assert.equal(fight.player.movementLostThisTurn, 0);
});

test('Consume Life targets a living zero-HP opponent and heals only after its failed save', () => {
  const enemy = combatant('Wisp', {hp:5, features:{consumeLife:{range:5, save:{ability:'con', dc:10}, healing:10}}});
  const begin = () => startD20Fight(combatant('Player', {hp:0}), encounter([enemy]), [combatant('Companion')]);
  const success = act(begin(), {kind:'consumeLife', actor:'enemy0', target:'player', distance:5, dice:[20]});
  assert.equal(success.groups[0].hp, 5); assert.equal(success.player.dead, undefined);
  const failure = act(begin(), {kind:'consumeLife', actor:'enemy0', target:'player', distance:5, dice:[1]});
  assert.equal(failure.player.dead, true); assert.equal(failure.groups[0].hp, 15);
  assert.throws(() => act(failure, {kind:'heal', target:'player', amount:5, reason:'Ordinary healing'}));
  assert.throws(() => act(failure, {kind:'consumeLife', actor:'enemy0', target:'player', distance:5}));
  assert.throws(() => act(begin(), {kind:'consumeLife', actor:'enemy0', target:'player', distance:6}));
});

test('an explicit temporary AC effect expires at its owner’s next turn start', () => {
  const player = combatant('Player', {conditions:[{name:'shielded',acBonus:5,expiresAtStart:true}]});
  let fight = startD20Fight(player, encounter([combatant('Enemy')]));
  fight = act(fight, {kind:'attack',actor:'enemy0',target:'player',attackIndex:0,dice:[13]});
  assert.equal(fight.player.hp,20); assert.equal(fight.events.at(-1).check.hit,false);
  fight = act(fight, {kind:'startTurn',actor:'player'});
  assert.equal(fight.player.conditions.length,0);
  fight = act(fight, {kind:'attack',actor:'enemy0',target:'player',attackIndex:0,dice:[13],damageDice:[[1]]});
  assert.equal(fight.player.hp,17);
});

test('disintegration at zero HP prevents ordinary healing during a party encounter', () => {
  const ray={name:'Disintegration',kind:'save',save:{ability:'dex',dc:14},damage:[{formula:'30',type:'force'}],disintegratesAtZero:true};
  const fight=startD20Fight(combatant('Player'),encounter([combatant('Ray user',{attacks:[ray]})]),[combatant('Companion')]);
  const result=act(fight,{kind:'attack',actor:'enemy0',target:'player',attackIndex:0,saveDice:[1]});
  assert.equal(result.status,'fighting');assert.equal(result.player.dead,true);
  assert.throws(()=>act(result,{kind:'heal',target:'player',amount:5,reason:'Healing'}));
});

test('Strength-zero death also prevents healing while another party member survives', () => {
  const enemy=combatant('Drainer');enemy.attacks[0].effects=[{kind:'strengthDrain',formula:'1d4'}];
  const fight=startD20Fight(combatant('Player',{abilityScores:{str:1}}),encounter([enemy]),[combatant('Companion')]);
  const result=act(fight,{kind:'attack',actor:'enemy0',target:'player',attackIndex:0,dice:[15],damageDice:[[1]],effectDice:[{damage:[1]}]});
  assert.equal(result.player.dead,true);assert.equal(result.status,'fighting');
  assert.throws(()=>act(result,{kind:'heal',target:'player',amount:5,reason:'Healing'}));
});

test('web cannot repeat on consecutive turns even after the old web is removed', () => {
  const enemy=combatant('Spider',{features:{webSelection:{die:6,minimum:5,webIndex:0,normalIndex:1,noConsecutiveWeb:true,noWebWhileTargetWebbed:true}}});
  enemy.attacks=[{name:'Web',bonus:4,range:30,longRange:60,damage:[],effects:[{kind:'condition',condition:webCondition()}]},enemy.attacks[0]];
  let fight=startD20Fight(combatant('Player'),encounter([enemy]));
  fight=act(fight,{kind:'startTurn',actor:'enemy0'});
  fight=act(fight,{kind:'attack',actor:'enemy0',target:'player',attackIndex:0,distance:10,dice:[15]});
  assert.throws(()=>act(fight,{kind:'attack',actor:'enemy0',target:'player',attackIndex:0,distance:10}));
  fight=act(fight,{kind:'removeCondition',target:'player',index:0,reason:'Cut free'});
  fight=act(fight,{kind:'startTurn',actor:'enemy0'});
  fight=act(fight,{kind:'selectAttack',actor:'enemy0',target:'player',distance:10,roll:6});
  assert.equal(fight.events.at(-1).selection.attackIndex,1);
  fight=act(fight,{kind:'startTurn',actor:'enemy0'});
  fight=act(fight,{kind:'selectAttack',actor:'enemy0',target:'player',distance:10,roll:6});
  assert.equal(fight.events.at(-1).selection.attackIndex,0);
});

test('unrelated restraint is not treated as an existing spider web', () => {
  const enemy=combatant('Spider',{features:{webSelection:{die:6,minimum:5,webIndex:0,normalIndex:1,noConsecutiveWeb:true,noWebWhileTargetWebbed:true}}});
  enemy.attacks.push({...enemy.attacks[0],name:'Bite'});
  const fight=startD20Fight(combatant('Player',{conditions:[{name:'restrained'}]}),encounter([enemy]));
  const result=act(fight,{kind:'selectAttack',actor:'enemy0',target:'player',distance:10,roll:6});
  assert.equal(result.events.at(-1).selection.attackIndex,0);
});

test('an attack-specific disadvantage leaves the other attacks unaffected', () => {
  const enemy = combatant('Goblin boss');
  enemy.attacks.push({...enemy.attacks[0], name:'Second scimitar swing', disadvantage:true});
  const fight = startD20Fight(combatant('Player'), encounter([enemy]));
  const first = act(fight, {kind:'attack', actor:'enemy0', target:'player', attackIndex:0, dice:[18], damageDice:[[1]]});
  const second = act(first, {kind:'attack', actor:'enemy0', target:'player', attackIndex:1, dice:[2,18]});
  assert.equal(first.events.at(-1).check.mode, 'normal');
  assert.equal(second.events.at(-1).check.mode, 'disadvantage');
  assert.equal(second.events.at(-1).check.natural, 2);
});

test('magic missile applies both darts without an attack roll or spending attack disadvantage', () => {
  const wizard = combatant('Wizard', {nextAttackDisadvantage:true, attacks:[{
    name:'Magic Missile', kind:'automatic', magical:true,
    damage:[{formula:'1d4+1',type:'force'},{formula:'1d4+1',type:'force'}],
  }]});
  const fight = startD20Fight(wizard, encounter([combatant('Armored target', {ac:100})]));
  const result = act(fight, {kind:'attack', actor:'player', target:'enemy0', attackIndex:0, damageDice:[[1],[4]]});
  assert.deepEqual(result.events.at(-1).check, {hit:true,critical:false,rolls:[]});
  assert.equal(result.groups[0].hp,13);
  assert.equal(result.player.nextAttackDisadvantage,true);
});

test('companion death saves do not require selecting second-player mode', () => {
  const opponents = {...encounter([combatant('Opponent')]), contextRules:{deathSavesWithCompanions:true}};
  const start = startD20Fight(combatant('Downed player',{hp:0}), opponents, [combatant('Sidekick')]);
  const revived = act(start, {kind:'deathSave', actor:'player', dice:[20]});
  assert.equal(revived.player.hp, 1);
  assert.equal(revived.secondPlayer, undefined);
  const unrelated = startD20Fight(combatant('Downed player',{hp:0}), encounter([combatant('Opponent')]), [combatant('Sidekick')]);
  assert.throws(() => act(unrelated, {kind:'deathSave', actor:'player', dice:[20]}), /unavailable/);
});

test('an enemy group can join on the second round while the lead enemy begins immediately', () => {
  const profiles = [combatant('Brigand'), {...combatant('Goblin'), count:2, arrivalRound:1}];
  let fight = startD20Fight(combatant('Player'), encounter(profiles));
  assert.deepEqual(fight.groups.map(enemy => Boolean(enemy.withdrawn)), [false, true, true]);
  assert.throws(() => act(fight, {kind:'attack',actor:'enemy1',target:'player',attackIndex:0}));
  fight = act(fight, {kind:'round'});
  assert.deepEqual(fight.groups.map(enemy => Boolean(enemy.withdrawn)), [false, false, false]);
  assert.deepEqual(fight.events.at(-1).effects.map(event => event.actor), ['enemy1','enemy2']);
});

test('the printed change-shape check occurs once and preserves the goblin’s wounds', () => {
  const goblin = combatant('Screwface', {hp:18,features:{changeShapeAtHp:{
    threshold:10, chance:50, name:'Screwface (worg)', size:'large',
    attacks:[{name:'Bite',bonus:5,damage:[{formula:'2d6+3',type:'piercing'}]}],
  }}});
  const initial = startD20Fight(combatant('Player'), encounter([goblin]));
  const strike = {kind:'attack',actor:'player',target:'enemy0',attackIndex:0,dice:[15],damageDice:[[6]]};
  const changed = d20Action(initial,{...strike,expectedRevision:initial.revision},() => .01);
  assert.equal(changed.groups[0].hp,10);
  assert.equal(changed.groups[0].maxHp,20);
  assert.equal(changed.groups[0].attacks[0].name,'Bite');
  const stayed = d20Action(initial,{...strike,expectedRevision:initial.revision},() => .99);
  assert.equal(stayed.groups[0].name,'Screwface');
  const wounded = d20Action(stayed,{...strike,expectedRevision:stayed.revision,damageDice:[[1]]},() => .01);
  assert.equal(wounded.groups[0].name,'Screwface');
});

test('a caged opponent can be targeted and needs its turn action to force the door', () => {
  const caged = combatant('Caged orc',{features:{cageEscape:{dc:15}}});
  let fight = startD20Fight(combatant('Player'), {...encounter([caged]),contextRules:{actionAllowance:{base:1}}});
  const strike = {kind:'attack',actor:'enemy0',target:'player',attackIndex:0,dice:[15],damageDice:[[1]]};
  assert.throws(() => act(fight,strike), /Unavailable combatant/);
  fight = act(fight,{kind:'attack',actor:'player',target:'enemy0',attackIndex:0,dice:[15],damageDice:[[1]]});
  assert.equal(fight.groups[0].hp,17);
  fight = act(fight,{kind:'escapeCage',actor:'enemy0',dice:[13]});
  assert.equal(fight.groups[0].caged,true);
  assert.throws(() => act(fight,{kind:'escapeCage',actor:'enemy0',dice:[14]}), /unavailable/);
  fight = act(fight,{kind:'round'});
  fight = act(fight,{kind:'escapeCage',actor:'enemy0',dice:[14]});
  assert.equal(fight.groups[0].caged,undefined);
  assert.throws(() => act(fight,strike), /unavailable/);
  fight = act(fight,{kind:'round'});
  assert.equal(act(fight,strike).player.hp,17);
});
