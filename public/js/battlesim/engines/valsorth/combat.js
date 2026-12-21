import {combatNumber, rollDie} from '../d20/dice.js';

export const weapons = Object.freeze({none:[1,0,false], dagger:[2,0,false], silverDagger:[2,0,false],
  shortSword:[3,0,false], sword:[4,0,false], mace:[4,0,false], sharpSword:[4,1,false],
  magicSword:[5,1,false], magicMace:[5,1,false], exceptionalSword:[6,2,false],
  axe:[6,0,true], hammer:[6,0,true], giantAxe:[7,0,true], bow:[4,0,true]});
export const armors = Object.freeze({none:[0,0], padded:[1,0], leather:[2,0], robe:[2,0],
  studded:[3,1], hides:[3,2], scales:[4,2], mail:[5,3], laminated:[6,5], plate:[7,4]});
export const shields = Object.freeze({none:0, light:2, heavy:3, mirror:0});
export const spellCosts = Object.freeze({missile:1, sunlight:3, fireball:3, shieldSpell:1, magicWeapon:1,
  greaterWeapon:4, lightWounds:1, moderateWounds:2, seriousWounds:3, criticalWounds:4,
  barkskin:2, magicVestment:3, stoneskin:5, disintegrate:5, confusion:1, trueStrike:1,
  hold:2, curse:3, stinkingCloud:3, massConfusion:4, fireShield:4, globe:4, restoration:4, bane:1,
  healLight:1,healModerate:2,healSerious:3,healFull:5,neutralize:4});
export const defaults = Object.freeze({hp:20,maxHp:20,str:1,dex:1,int:0,wis:0,essence:0,magnitude:0,
  weapon:'sword',armor:'none',shield:'none',arrows:0,bowRank:0,dualRank:0,unarmed:false,defensive:false,
  athletics:false,medallion:false,ring:false,necklace:false,gauntlet:false,dagger:false,hasBow:false,
  strengthLoss:0,strengthPotions:0,speedPotions:0,furyUses:0,known:[],scrolls:[],missileCharges:0,
  healingPotions:0,greaterHealingPotions:0,medicine:false,poisoned:false,magicBlocked:false,
  ownedWeapons:[],ownedArmors:[],ownedShields:[],disintegrateCharge:false});

const alive = fight => fight.enemies.filter(enemy => enemy.hp > 0);
const check = (d, bonus, defense) => d === 20 || (d !== 1 && d + bonus >= defense);
const number = (n, min=0, max=9999) => combatNumber(n,min,max);
const text = value => {if (typeof value !== 'string' || !value.trim() || value.length > 200) throw new RangeError('Invalid opponent'); return value.trim();};

export function normalizeEncounter(source) {
  if (!Array.isArray(source.enemies) || !source.enemies.length || source.enemies.length > 10) throw new RangeError('Invalid enemies');
  return {...structuredClone(source), name:text(source.name), enemies:source.enemies.map(enemy => ({name:text(enemy.name),
    attack:number(enemy.attack,-99,99),defense:number(enemy.defense,0,99),hp:number(enemy.hp,1),damage:number(enemy.damage)}))};
}

export function normalizePlayer(source) {
  const player = {...defaults,...structuredClone(source)};
  for (const key of ['hp','maxHp','essence','arrows','strengthLoss','strengthPotions','speedPotions','furyUses','missileCharges','healingPotions','greaterHealingPotions']) number(player[key]);
  for (const key of ['str','dex','int','wis']) number(player[key],-20,30);
  number(player.magnitude,0,5); number(player.bowRank,0,2); number(player.dualRank,0,2);
  if (player.hp < 1 || player.hp > player.maxHp || !Object.hasOwn(weapons,player.weapon) || !Object.hasOwn(armors,player.armor)
    || !Object.hasOwn(shields,player.shield) || !player.known.every(key=>Object.hasOwn(spellCosts,key))
    || !player.scrolls.every(key=>['missile','magicWeapon','disintegrate'].includes(key))) throw new RangeError('Invalid character');
  for(const [list,catalog,current] of [['ownedWeapons',weapons,player.weapon],['ownedArmors',armors,player.armor],['ownedShields',shields,player.shield]]) {
    if(!Array.isArray(player[list])||player[list].some(key=>!Object.hasOwn(catalog,key)))throw new RangeError('Invalid equipment');
    player[list]=[...new Set(['none',current,...player[list]])];
  }
  return player;
}

export function combatStats(fight, defenseShift=0, dual=false) {
  const p=fight.player, e=fight.effects, [reduction, penalty]=armors[p.armor];
  const [baseDamage,weaponBonus,twoHands]=weapons[p.weapon];
  const str=p.str-p.strengthLoss+(p.gauntlet?2:0)+(p.medallion?1:0)+(e.strength?5:0);
  const dex=p.dex+(p.ring?1:0)+(e.speed?5:0)-penalty;
  const bow=dex+2*Math.max(0,p.bowRank-1);
  const unarmed=fight.opponent.rules?.unarmed;
  const attack=dex+weaponBonus+(e.fury?2:0)+e.weapon-defenseShift-(p.weapon==='none'?(p.unarmed?2:4):0);
  const damage=Math.max(0,baseDamage+(['dagger','silverDagger','bow'].includes(p.weapon)?0:str)+e.weapon+(e.fury?4:0));
  const defense=10+dex+defenseShift-(e.fury?2:0)+(p.necklace?1:0)+(e.shield?2:0)+(dual||twoHands?0:shields[p.shield]);
  return {str,dex,bow,attack:unarmed?dex-(p.unarmed?2:4):p.weapon==='bow'?bow-defenseShift:attack,
    damage:unarmed?Math.max(0,1+str):damage,defense:unarmed?10+p.dex:defense,reduction:unarmed?0:reduction+e.reduction};
}

export function startFight(player, encounter, setup={}) {
  const opponent=normalizeEncounter(encounter), p=normalizePlayer(player);
  const enemies=opponent.enemies.map(enemy=>({...enemy,maxHp:enemy.hp}));
  if (opponent.rules?.carryEnemy && setup.enemyHp != null) enemies[0].hp=number(setup.enemyHp,1,enemies[0].maxHp);
  return {rulesVersion:1,player:p,opponent,enemies,status:'fighting',round:0,opening:opponent.opening??0,
    originalHp:p.hp,wounds:opponent.rules?.carryWounds?number(setup.wounds??0):0,allyHp:16,stung:false,
    effects:{strength:0,speed:0,fury:false,weapon:0,shield:0,reduction:0,confusion:0,confused:-1,hold:0,held:-1,
      massConfusion:0,stunned:0,curse:-1,bane:false,trueStrike:false,fireShield:false,globe:false,
      skip:opponent.rules?.skipSetup?number(setup.skip??0,0,3):0,trapped:!!(opponent.rules?.web&&setup.trapped)},log:[]};
}

function finish(fight,status,destination=null) {
  fight.status=status;fight.destination=destination;
  if (fight.opponent.rules?.unarmed) fight.player.hp=fight.originalHp;
}
function terminal(fight) {
  if (fight.status!=='fighting') return true;
  if (fight.player.hp<=0) finish(fight,'loss',fight.opponent.loss??null);
  else if (!alive(fight).length) finish(fight,'win',fight.opponent.win??null);
  return fight.status!=='fighting';
}
function suffer(fight,damage) {
  const loss=Math.min(fight.player.hp,Math.max(0,damage)); fight.player.hp-=loss;fight.wounds+=loss;return loss;
}
function impact(fight,index,die,bonus,damage,automatic=false,actor='player') {
  const enemy=fight.enemies[index];
  if (!automatic&&fight.effects.trueStrike) {bonus+=10;fight.effects.trueStrike=false;}
  if (!enemy||enemy.hp<=0) return;
  const hit=automatic||check(die,bonus,enemy.defense), loss=hit?Math.min(enemy.hp,Math.max(0,damage)):0;
  enemy.hp-=loss;fight.log.push({actor,target:index,die,bonus,defense:enemy.defense,hit,damage:loss});
}
function incident(fight,destination,loss=false) {finish(fight,loss?'loss':'interrupted',destination);}

function response(fight,roll,shift=0,dual=false) {
  const r=fight.opponent.rules??{},e=fight.effects,p=fight.player;
  if (terminal(fight)) return;
  if (r.beforeResponse) {finish(fight,'interrupted',fight.opponent.timeout);return;}
  if (r.allyDamage) impact(fight,fight.enemies.findIndex(v=>v.hp>0),20,0,r.allyDamage,true,'ally');
  if (r.kiena) {
    const die=roll(20); if (die===1) {incident(fight,447);return;}
    impact(fight,fight.enemies.findIndex(v=>v.hp>0),die,3,5,false,'ally');
  }
  if (terminal(fight)) return;
  if (e.skip) e.skip--;
  else {
    const group=alive(fight).length-1, stats=combatStats(fight,shift,dual);
    for (const [index,enemy] of fight.enemies.entries()) {
      if (enemy.hp<=0||e.stunned||(e.held===index&&e.hold)) continue;
      if ((e.massConfusion||(e.confused===index&&e.confusion))&&roll(2)===1) continue;
      const attack=enemy.attack-(e.bane?1:0)-(e.curse===index?6:0);
      if (e.fireShield&&!r.fireShieldAbsorb) {impact(fight,index,20,0,Math.floor(roll(20)/2),true);if(enemy.hp===0)continue;}
      const die=roll(20);
      if (r.kiena&&roll(2)===1) {
        const hit=check(die,attack,15), damage=hit?Math.min(fight.allyHp,enemy.damage):0;fight.allyHp-=damage;
        fight.log.push({actor:'enemy',target:'ally',index,die,bonus:attack,defense:15,hit,damage});
        if (!fight.allyHp) {incident(fight,447);return;}continue;
      }
      if (die===20&&r.enemyCritical) {incident(fight,r.enemyCritical,!!r.enemyCriticalLoss);return;}
      if (die===20&&(r.projectile||r.terror)) {
        if (e.globe) continue;
        if (r.terror) {if(roll(20)+p.wis<15){incident(fight,r.terror,true);return;}continue;}
        fight.log.push({actor:'enemy',index,die,bonus:attack+group,hit:true,damage:suffer(fight,Math.floor(roll(20)/2)+r.projectile)});
      } else if (r.orb&&die+attack>20) {
        if (roll(20)+stats.dex+(p.athletics||p.shield==='heavy'?4:0)<16) {incident(fight,r.orb,true);return;}
      } else {
        const hit=check(die,attack+group,stats.defense); let damage=0;
        if (hit) {
          damage=Math.max(0,enemy.damage-stats.reduction);
          if (e.fireShield&&r.fireShieldAbsorb) damage=0;
          if (r.ghost) {damage=3;enemy.hp=0;}
          if (r.damageIncident&&damage>10) {incident(fight,r.damageIncident,true);return;}
          if (r.grapple&&die===20&&roll(20)+stats.str<15) damage+=4;
          if (r.web&&die===20) {damage+=Math.floor(roll(20)/2);fight.stung=true;}
          damage=suffer(fight,damage);
        }
        fight.log.push({actor:'enemy',index,die,bonus:attack+group,defense:stats.defense,hit,damage});
      }
      if (terminal(fight)) return;
    }
  }
  for (const key of ['strength','speed','shield','confusion','hold','massConfusion','stunned']) e[key]=Math.max(0,e[key]-1);
  if (!terminal(fight)&&fight.opponent.limit&&fight.round>=fight.opponent.limit) finish(fight,r.timeoutLoss?'loss':'interrupted',fight.opponent.timeout);
}

export function validateFight(fight) {
  if (fight?.rulesVersion!==1||!['fighting','win','loss','interrupted','fled'].includes(fight.status)
    ||!Array.isArray(fight.enemies)||!Array.isArray(fight.log)||!fight.effects) throw new RangeError('Invalid battle');
  number(fight.round);number(fight.player.hp,0,fight.player.maxHp);return fight;
}

const simpleSpells = new Set(['missile','sunlight','fireball','shieldSpell','magicWeapon','greaterWeapon','lightWounds',
  'moderateWounds','seriousWounds','criticalWounds','barkskin','magicVestment','stoneskin','disintegrate']);

function spellSource(fight,key) {
  const p=fight.player,e=fight.effects,r=fight.opponent.rules??{},cost=spellCosts[key];
  if (!cost||p.magicBlocked||r.noMagic||r.unarmed||p.magnitude<(simpleSpells.has(key)?0:cost)) return null;
  if (key.startsWith('heal')&&p.hp>=p.maxHp||key==='neutralize'&&!p.poisoned)return null;
  if (key==='fireball'&&r.fireShieldAbsorb||key==='disintegrate'&&r.orb) return null;
  if (key==='shieldSpell'&&e.shield||key==='magicWeapon'&&e.weapon||key==='greaterWeapon'&&e.weapon>=4
    ||key==='barkskin'&&e.reduction>=2||key==='magicVestment'&&e.reduction>=4||key==='stoneskin'&&e.reduction>=10
    ||key==='confusion'&&e.confusion||key==='trueStrike'&&e.trueStrike||key==='hold'&&(!r.holdAllowed||p.int<=0||e.hold)
    ||key==='massConfusion'&&e.massConfusion||key==='fireShield'&&e.fireShield||key==='globe'&&e.globe
    ||key==='restoration'&&!p.strengthLoss||key==='bane'&&e.bane) return null;
  if (simpleSpells.has(key)) {
    if(key==='disintegrate'&&p.disintegrateCharge) return 'charge';
    if(p.scrolls.includes(key)&&key!=='magicWeapon') return 'scroll';
    if(!e.trapped&&p.known.includes(key)&&p.essence>=cost) return 'essence';
    if(key==='missile'&&p.missileCharges>0) return 'wand';
    if(key==='magicWeapon'&&p.scrolls.includes(key)) return 'scroll';
  } else if(!e.trapped&&p.known.includes(key)&&p.essence>=cost) return 'essence';
  return null;
}

export function availableActions(fight,target=fight.enemies.findIndex(v=>v.hp>0)) {
  if (fight.status!=='fighting') return [];
  const p=fight.player,e=fight.effects,r=fight.opponent.rules??{};
  const actions=['attack'];
  if (p.defensive&&!r.unarmed) actions.push('defend1','defend2','defend3');
  if (!r.unarmed&&p.dualRank&&(p.dagger||p.ownedWeapons.includes('dagger'))&&['sword','shortSword','sharpSword','magicSword','mace','magicMace'].includes(p.weapon)) actions.push('dual');
  if(fight.opening&&p.arrows&&p.bowRank&&(p.hasBow||p.ownedWeapons.includes('bow'))) actions.push('arrow');
  if (!r.unarmed) {
    if(p.strengthPotions&&!e.strength) actions.push('strengthPotion');
    if(p.speedPotions&&!e.speed) actions.push('speedPotion');
    if(p.furyUses&&!e.fury) actions.push('fury');
  }
  for (const key of Object.keys(spellCosts)) if (spellSource(fight,key)&&!(key==='curse'&&e.curse===target)) actions.push(key);
  if(p.healingPotions&&(p.hp<p.maxHp||p.poisoned))actions.push('healingPotion');
  if(p.greaterHealingPotions&&p.hp<p.maxHp)actions.push('greaterHealingPotion');
  if(!r.unarmed) {
    for (const [field,list] of [['weapon','ownedWeapons'],['armor','ownedArmors'],['shield','ownedShields']]) {
      for (const value of p[list]) if(value!==p[field]&&(field!=='shield'||!weapons[p.weapon][2]||value==='none'))actions.push(`${field}:${value}`);
    }
  }
  if (fight.opponent.flee) actions.push('flee');
  return actions;
}

function consumeSpell(fight,key,source) {
  const p=fight.player;
  if(source==='essence') p.essence-=spellCosts[key];
  if(source==='scroll') p.scrolls.splice(p.scrolls.indexOf(key),1);
  if(source==='wand') p.missileCharges--;
  if(source==='charge') p.disintegrateCharge=false;
}

function cast(fight,key,target,roll) {
  const p=fight.player,e=fight.effects,r=fight.opponent.rules??{},source=spellSource(fight,key);
  consumeSpell(fight,key,source);
  if(!key.startsWith('heal')&&key!=='neutralize')fight.opening=0;
  fight.log.push({actor:'spell',spell:key,source});
  const direct = (damage) => impact(fight,target,20,0,damage,true);
  const group = (damage) => fight.enemies.forEach((_,index)=>impact(fight,index,20,0,damage,true));
  const touch = (damageRoll) => impact(fight,target,roll(20),combatStats(fight).attack,damageRoll());
  switch(key) {
    case 'missile': direct(Math.floor(roll(20)/2)); break;
    case 'sunlight': direct(roll(20)+roll(20)); break;
    case 'fireball': group(Math.max(0,roll(20)+p.int));break;
    case 'shieldSpell': e.shield=5;return;
    case 'magicWeapon': e.weapon=1;break;
    case 'greaterWeapon': e.weapon=4;break;
    case 'lightWounds': touch(()=>Math.max(0,Math.floor(roll(20)/4)+p.int));break;
    case 'moderateWounds': touch(()=>Math.max(0,Math.floor(roll(20)/2)+p.int));break;
    case 'seriousWounds': touch(()=>Math.max(0,roll(20)+p.int));break;
    case 'criticalWounds': touch(()=>Math.max(0,roll(20)+roll(20)+p.int));break;
    case 'barkskin': e.reduction=2;break;
    case 'magicVestment': e.reduction=4;break;
    case 'stoneskin': e.reduction=10;break;
    case 'disintegrate': direct(1000);break;
    case 'confusion': if(!r.confusionImmune){e.confused=target;e.confusion=2;}break;
    case 'trueStrike': e.trueStrike=true;break;
    case 'hold': e.held=target;e.hold=p.int;break;
    case 'curse': e.curse=target;break;
    case 'stinkingCloud': if(!r.cloudImmune){group(Math.max(0,Math.floor(roll(20)/4)+p.int));e.stunned=1;}break;
    case 'massConfusion': if(!r.confusionImmune)e.massConfusion=5;break;
    case 'fireShield': e.fireShield=true;break;
    case 'globe': e.globe=true;break;
    case 'restoration': p.strengthLoss=0;break;
    case 'bane': e.bane=true;break;
    case 'healLight': recover(p,Math.floor(roll(20)/4)+p.wis);return;
    case 'healModerate': recover(p,Math.floor(roll(20)/2)+p.wis);return;
    case 'healSerious': recover(p,roll(20)+p.wis);return;
    case 'healFull': recover(p,p.maxHp);return;
    case 'neutralize': p.poisoned=false;return;
  }
  fight.round++;response(fight,roll);
}

function recover(player,amount) {player.hp=Math.min(player.maxHp,player.hp+Math.max(0,amount));}

export function resolveAction(previous,action,target=0,roll=sides=>rollDie(sides)) {
  validateFight(previous);const fight=structuredClone(previous),p=fight.player,e=fight.effects,r=fight.opponent.rules??{};
  const chosen=fight.enemies[target]?.hp>0?target:fight.enemies.findIndex(v=>v.hp>0);
  if (!availableActions(fight,chosen).includes(action)) throw new RangeError('Unavailable combat action');
  const die=sides=>number(roll(sides),1,sides);
  if (action==='flee') {finish(fight,'fled',fight.opponent.flee);return fight;}
  if(action.includes(':')) {
    const [field,value]=action.split(':');p[field]=value;
    if(field==='weapon'&&weapons[value][2])p.shield='none';
    fight.log.push({actor:'equip',item:value});return fight;
  }
  if(action==='healingPotion'||action==='greaterHealingPotion') {
    const normal=action==='healingPotion';
    if(normal){p.healingPotions--;p.poisoned=false;}else p.greaterHealingPotions--;
    recover(p,(normal?Math.floor(die(20)/2):die(20)+4)+(p.medicine?4:0));
    fight.log.push({actor:'recovery',item:action});return fight;
  }
  if (action==='strengthPotion'||action==='speedPotion'||action==='fury') {
    if(action==='strengthPotion'){p.strengthPotions--;e.strength=5;}
    if(action==='speedPotion'){p.speedPotions--;e.speed=5;}
    if(action==='fury'){p.furyUses--;e.fury=true;}
    return fight;
  }
  if(Object.hasOwn(spellCosts,action)) {cast(fight,action,chosen,die);return fight;}
  const shift=action.startsWith('defend')?Number(action.at(-1)):0, dual=action==='dual', arrow=action==='arrow';
  const stats=combatStats(fight,shift,dual), natural=die(20);
  if(arrow){p.arrows--;fight.opening--;}
  else{fight.round++;fight.opening=0;}
  let attack=stats.attack,damage=stats.damage;
  if(arrow){attack=stats.bow;damage=4;}
  else if(p.weapon==='bow'&&!r.unarmed){attack=stats.dex-4;damage=Math.max(0,1+stats.str);}
  if(e.trapped&&!dual)attack-=2;
  if(!dual&&natural===1) {
    if(r.breakWeapon&&p.weapon!=='none'){incident(fight,r.breakWeapon);return fight;}
    if(r.playerCritical){incident(fight,r.playerCritical,true);return fight;}
    if(r.selfDamage)suffer(fight,r.selfDamage);
  }
  if(dual) {
    const penalty=p.dualRank===2?2:4;
    impact(fight,chosen,natural,attack-penalty,damage);
    const second=fight.enemies[chosen].hp>0?chosen:fight.enemies.findIndex(v=>v.hp>0);
    impact(fight,second,die(20),attack-penalty-2,2);
  } else impact(fight,chosen,natural,attack,damage);
  if(arrow)terminal(fight);else response(fight,die,shift,dual);
  return fight;
}
