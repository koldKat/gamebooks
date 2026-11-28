// Maintain independent d20 encounters with immutable actions and revision checks.
import {combatNumber, damageExpression, rollAttack, rollCheck, rollDamage, rollSave} from './dice.js';
import {DAMAGE_TYPES, activeDefenses, validateDefenses, validateVitality, mitigateDamage, isDefeated, healDamage} from './damage.js';
import {addCondition, validateCondition, validateHitEffects, armorClass, attackConditions, actorSave, blessingBonus, cannotAct, hasCondition,
  resolveDamageFeatures, resolveHitEffects, endActorTurn} from './effects.js';
import {normalizeSpellcasting, validatePendingCast, beginCast, finishCast, normalizeItemSpells, beginItemCast} from './spells.js';
import {canUseWarPriest, spendCombatAction, restoreCombatAction} from './action-allowance.js';
import {startActorTurn, selectActorAttack, beforeActorAttack, afterActorAttack, attemptEscape, damageWeb} from './tactics.js';
import {ADJUSTMENTS, applyCombatAdjustment} from './adjustments.js';
import {prepareD20Encounter, summonReinforcements, recurringEnemyTurn, resolveEncounterSupport,
  breakSummoningBond, resolveGroupMorale, encounterHazard, consumeLife} from './encounters.js';
import {sourceAttackContext} from './attack-context.js';
import {SOURCE_ACTIONS, sourceTurnEffects, sourceAttackEffects, finishFrozenLimbTurn, releaseFrozenLimbs,
  sourceDamageTransitions, sourceEnvironmentalAction,
  beginAttackedForm, endSourceTurn, useEncounterAsset} from './source-effects.js';
import {sourceEscape, opportunityRetreat} from './source-escape.js';
import {SOURCE_SPELL_ACTIONS, sourceSpellAction, reflectResolvedCast} from './source-spells.js';
import {PRINTED_HEALING_ACTIONS, printedArmorReaction, printedDamageShield, printedSmite,
  resolvePrintedHealing, selectPrintedTurn} from './printed-actions.js';

export const ABILITIES = Object.freeze(['str', 'dex', 'con', 'int', 'wis', 'cha']);
export const isD20Enemy = (key, actor) => key.startsWith('enemy') && !actor?.friendlyToParty;
const statuses = new Set(['fighting', 'win', 'loss', 'fled', 'cancelled']);
function name(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 200) throw new RangeError('Invalid combat name');
  return value.trim();
}

export function normalizeD20Actor(source) {
  if (!source || typeof source !== 'object') throw new RangeError('Invalid combatant');
  const actor = structuredClone(source);
  actor.name = name(source.name ?? source.displayName);
  actor.hp = combatNumber(source.hp);
  actor.maxHp = combatNumber(source.maxHp ?? source.hp, 1);
  actor.baseMaxHp = combatNumber(source.baseMaxHp ?? actor.maxHp, actor.maxHp);
  actor.ac = combatNumber(source.ac, 0, 1000);
  if (source.initiativeBonus != null) combatNumber(source.initiativeBonus, -1000, 1000);
  if (actor.level != null) combatNumber(actor.level, 1, 100);
  if (actor.criticalThreshold != null) combatNumber(actor.criticalThreshold, 2, 20);
  if (actor.actionRound != null) combatNumber(actor.actionRound);
  if (actor.actionsSpent != null) combatNumber(actor.actionsSpent, 0, 100);
  validateVitality(actor);
  if (!source.abilities || !source.saves || !Array.isArray(source.attacks) || !source.attacks.length || source.attacks.length > 20) {
    throw new RangeError('Enter complete combat stats');
  }
  for (const key of ABILITIES) {
    combatNumber(source.abilities[key], -1000, 1000);
    combatNumber(source.saves[key], -1000, 1000);
  }
  actor.defenses = validateDefenses(source.defenses);
  actor.attacks = source.attacks.map(attack => {
    name(attack.name);
    if (attack.kind != null && !['attack', 'save', 'automatic'].includes(attack.kind)) throw new RangeError('Invalid attack kind');
    if (attack.kind === 'save') {
      if (!ABILITIES.includes(attack.save?.ability)) throw new RangeError('Invalid attack save');
      combatNumber(attack.save.dc, 0, 1000);
    } else if (attack.kind !== 'automatic') combatNumber(attack.bonus, -1000, 1000);
    if (!Array.isArray(attack.damage) || attack.damage.length > 10) throw new RangeError('Invalid attack damage');
    if (attack.drainDamageType != null && !attack.damage.some(part => part.type === attack.drainDamageType)) {
      throw new RangeError('Invalid vitality drain');
    }
    if (attack.requiredTargetConditions != null) {
      if (!Array.isArray(attack.requiredTargetConditions) || !attack.requiredTargetConditions.length) {
        throw new RangeError('Invalid attack target conditions');
      }
      attack.requiredTargetConditions.forEach(name => validateCondition({name}));
    }
    for (const part of attack.damage) {
      damageExpression(part.formula);
      if (!DAMAGE_TYPES.includes(part.type)) throw new RangeError('Invalid damage type');
      if (part.fixed != null) combatNumber(part.fixed);
      if (part.ability != null && !ABILITIES.includes(part.ability)) throw new RangeError('Invalid damage ability');
      if (part.save) {
        if (!ABILITIES.includes(part.save.ability)) throw new RangeError('Invalid damage save');
        combatNumber(part.save.dc, 0, 1000);
      }
    }
    if (attack.weakenedAtHp) {
      combatNumber(attack.weakenedAtHp.below, 1);
      damageExpression(attack.weakenedAtHp.formula);
    }
    if (attack.rerollDamageBelow != null) combatNumber(attack.rerollDamageBelow, 2, 1001);
    if (attack.actionCost != null) combatNumber(attack.actionCost, 1, 20);
    if (attack.maxUses != null) combatNumber(attack.maxUses, 1, 100);
    if (attack.maxPerRound != null) combatNumber(attack.maxPerRound, 1, 20);
    if (attack.recharge != null) combatNumber(attack.recharge, 2, 6);
    if (attack.slotLevel != null) combatNumber(attack.slotLevel, 1, 9);
    if (attack.sneakAttack != null) damageExpression(attack.sneakAttack);
    if (attack.freezeLimb && attack.kind !== 'save') throw new RangeError('Invalid freeze attack');
    for (const key of ['magical', 'silvered', 'sacrificesAttacker', 'freezeLimb']) {
      if (attack[key] !== undefined && typeof attack[key] !== 'boolean') throw new RangeError('Invalid attack');
    }
    if (attack.ability != null && !ABILITIES.includes(attack.ability)) throw new RangeError('Invalid attack ability');
    const effects = validateHitEffects(attack.effects);
    for (const effect of effects) {
      if (effect.damageSaveIndex != null
          && !attack.damage[combatNumber(effect.damageSaveIndex, 0, attack.damage.length - 1)]?.save) {
        throw new RangeError('Missing shared damage saving throw');
      }
    }
    return {...structuredClone(attack), effects};
  });
  actor.conditions = source.conditions == null ? [] : structuredClone(source.conditions);
  if (!Array.isArray(actor.conditions) || actor.conditions.length > 30) throw new RangeError('Invalid conditions');
  actor.conditions = actor.conditions.map(validateCondition);
  if (actor.conditionImmunities != null) {
    if (!Array.isArray(actor.conditionImmunities)) throw new RangeError('Invalid condition immunities');
    actor.conditionImmunities.forEach(value => validateCondition({name:value}));
  }
  if (actor.tags != null && (!Array.isArray(actor.tags) || actor.tags.some(tag => typeof tag !== 'string' || !tag || tag.length > 60))) throw new RangeError('Invalid creature tags');
  if (actor.magicResistance != null && typeof actor.magicResistance !== 'boolean') throw new RangeError('Invalid magic resistance');
  if (actor.features?.undeadFortitude) combatNumber(actor.features.undeadFortitude.dcBase, 0, 1000);
  if (actor.features?.zeroHpRecovery) {
    const recovery = actor.features.zeroHpRecovery;
    combatNumber(recovery.amount, 1);
    if (!Array.isArray(recovery.blockedBy) || recovery.blockedBy.some(type => !DAMAGE_TYPES.includes(type))) throw new RangeError('Invalid recovery rule');
  }
  if (actor.features?.abilityDrain) {
    const drain = actor.features.abilityDrain;
    combatNumber(drain.range, 1);
    combatNumber(drain.dc, 1, 1000);
    combatNumber(drain.recharge, 2, 6);
  }
  if (actor.features?.turnInvisibility) combatNumber(actor.features.turnInvisibility.recharge, 2, 6);
  if (actor.arrivalRound != null) combatNumber(actor.arrivalRound, 1, 100);
  if (actor.spentRechargeAttacks != null && (!Array.isArray(actor.spentRechargeAttacks)
      || actor.spentRechargeAttacks.some(index => !actor.attacks[index]?.recharge))) {
    throw new RangeError('Invalid recharging attack');
  }
  if (actor.features?.secondWind) {
    combatNumber(actor.features.secondWind.hp, 1);
    damageExpression(actor.features.secondWind.formula);
  }
  if (actor.features?.damageShield) {
    const {minimumDamage, slotLevel, ac} = actor.features.damageShield;
    combatNumber(minimumDamage, 1);
    combatNumber(slotLevel, 1, 9);
    combatNumber(ac, 1, 1000);
  }
  if (actor.features?.guidedStrike != null) combatNumber(actor.features.guidedStrike, 1, 100);
  if (actor.features?.warPriest != null) combatNumber(actor.features.warPriest, 1, 100);
  if (actor.features?.hexbladeCurse) {
    const curse = actor.features.hexbladeCurse;
    combatNumber(curse.range, 1);
    combatNumber(curse.duration, 1, 100);
    combatNumber(curse.damageBonus);
    combatNumber(curse.criticalThreshold, 2, 20);
    combatNumber(curse.healing);
  }
  if (actor.zeroRecoveryTurn != null) combatNumber(actor.zeroRecoveryTurn, 1);
  if (actor.dead != null && (typeof actor.dead !== 'boolean' || actor.dead && actor.hp !== 0)) throw new RangeError('Invalid dead combatant');
  if (actor.withdrawn != null && typeof actor.withdrawn !== 'boolean') throw new RangeError('Invalid withdrawn combatant');
  if (actor.encounterAdvantageCharges != null) combatNumber(actor.encounterAdvantageCharges, 0, 100);
  if (actor.spellcasting) {
    const normalized = normalizeSpellcasting(actor.spellcasting, actor.spellSlots);
    actor.spellcasting = normalized.casting; actor.spellSlots = normalized.slots;
  } else if (actor.spellSlots) throw new RangeError('Missing spellcasting rules');
  if (actor.itemSpells != null) actor.itemSpells = normalizeItemSpells(actor.itemSpells);
  validatePendingCast(actor);
  return actor;
}

function party(fight) { return [fight.player, ...fight.companions]; }
function playerCharacters(fight) {
  return party(fight).filter(actor => !actor.untrackedStoryAlly && !actor.features?.ignoreForPartyDefeat);
}
export function hasDeathSaves(fight) {
  return fight.secondPlayer === true || (fight.opponent.contextRules?.deathSavesWithCompanions === true
    && playerCharacters(fight).length > 1);
}
function enemiesDefeated(fight) {
  return fight.groups.every(actor => actor.arrivalRound == null && (isDefeated(actor) || actor.friendlyToParty));
}
function objectiveMet(fight) {
  const rounds = fight.opponent.options?.surviveRounds;
  return enemiesDefeated(fight) || rounds != null && fight.round >= combatNumber(rounds, 1, 100);
}
function actorAt(fight, key) {
  if (key === 'player') return fight.player;
  const match = /^(ally|enemy)(\d{1,2})$/.exec(key);
  if (!match) throw new RangeError('Invalid combat target');
  const actors = match[1] === 'ally' ? fight.companions : fight.groups;
  const actor = actors[combatNumber(Number(match[2]), 0, actors.length - 1)];
  if (!actor) throw new RangeError('Unavailable combat target');
  return actor;
}
function replaceActor(fight, key, value) {
  const original = actorAt(fight, key);
  for (const key of Object.keys(original)) if (!(key in value)) delete original[key];
  Object.assign(original, value);
}
function playerSideDefeated(fight) {
  const defeatThreshold = fight.opponent.options?.playerDefeatAtOrBelow;
  return playerCharacters(fight).every(isDefeated)
    || defeatThreshold != null && fight.player.hp <= combatNumber(defeatThreshold, 0);
}
function terminal(fight) {
  if (playerSideDefeated(fight)) fight.status = 'loss';
  else if (objectiveMet(fight)) fight.status = 'win';
  if (fight.status !== 'fighting') fight.phase = 'complete';
}

export function startD20Fight(player, encounter, companions = [], setup = {}) {
  if (!encounter || !Array.isArray(encounter.profiles) || !encounter.profiles.length || encounter.profiles.length > 20
      || !Array.isArray(companions) || companions.length > 5) throw new RangeError('Invalid encounter');
  if (encounter.options?.noCompanions && companions.length ||
      companions.some(actor => encounter.options?.excludeAllies?.includes(actor.key))) {
    throw new RangeError('This combatant cannot join the encounter');
  }
  const opponent = structuredClone(encounter); opponent.name = name(encounter.name);
  const secondPlayer = Boolean(setup.secondPlayer && opponent.contextRules?.secondPlayerSetup);
  const groupMultiplier = secondPlayer && encounter.options?.doubleEnemiesWithSecondPlayer ? 2 : 1;
  const bossScaling = secondPlayer && encounter.options?.scaleBossWithSecondPlayer;
  if (bossScaling && (encounter.profiles.length !== 1 || (encounter.profiles[0].count ?? 1) !== 1 || groupMultiplier !== 1)) {
    throw new RangeError('A scaled boss must fight alone');
  }
  const delayed = opponent.options?.conditionalArrivals;
  const profiles = delayed && setup.conditionalArrivals
    ? [...opponent.profiles,{...delayed.profile,arrivalRound:combatNumber(delayed.round,2,100)-1}]
    : opponent.profiles;
  const groups = profiles.flatMap(profile => Array.from({length:combatNumber(profile.count ?? 1, 1, 20) * groupMultiplier},
    () => {
      if (!bossScaling) return normalizeD20Actor(profile);
      const baseMaxHp = Math.floor((profile.baseMaxHp ?? profile.maxHp ?? profile.hp) * 1.5);
      const maxHp = Math.floor((profile.maxHp ?? profile.hp) * 1.5);
      return normalizeD20Actor({...profile, hp:maxHp - ((profile.maxHp ?? profile.hp) - profile.hp),
        baseMaxHp, maxHp, ac:profile.ac + 2});
    }));
  if (groups.length > 30 || groups.some(actor => actor.hp === 0)) throw new RangeError('Invalid opponent group');
  const fight = {family:'d20', rulesVersion:1, player:normalizeD20Actor(player),
    companions:companions.map(normalizeD20Actor), groups, opponent, status:'fighting', phase:'combat',
    round:0, revision:0, events:[], ...(secondPlayer ? {secondPlayer:true} : {})};
  if (opponent.options?.recurringEnemies && setup.hasSummoningToken === true) fight.hasSummoningToken = true;
  const support = opponent.options?.untrackedAlly;
  if (support) {
    if (fight.companions.length >= 5) throw new RangeError('Too many combatants');
    fight.companions.push(normalizeD20Actor({...support,untrackedStoryAlly:true}));
  }
  if (playerCharacters(fight).every(actor => actor.hp === 0)) throw new RangeError('No conscious player combatant');
  prepareD20Encounter(fight, setup);
  if (opponent.options?.startingPlayerDamage || opponent.options?.playerDefeatAtOrBelow != null
      || groups.some(actor => actor.withdrawn && !actor.awaitingReinforcement)) terminal(fight);
  return validateD20Fight(fight);
}

export function validateD20Fight(fight) {
  if (!fight || fight.family !== 'd20' || fight.rulesVersion !== 1 || !statuses.has(fight.status)
      || !Array.isArray(fight.groups) || !fight.groups.length || fight.groups.length > 30
      || !Array.isArray(fight.companions) || fight.companions.length > 5
      || !Array.isArray(fight.events) || fight.events.length > 100) throw new RangeError('Invalid saved fight');
  combatNumber(fight.revision); combatNumber(fight.round);
  if (!Array.isArray(fight.openingAttacks) || fight.openingAttacks.length > 30) throw new RangeError('Invalid opening attacks');
  for (const key of fight.openingAttacks) actorAt(fight, key);
  name(fight.opponent?.name);
  for (const actor of [...party(fight), ...fight.groups]) {
    // Maximum-HP drain can kill a combatant by reducing their maximum to zero.
    validateVitality(actor);
    normalizeD20Actor({...actor, maxHp:Math.max(1, actor.maxHp)});
  }
  if (fight.status === 'fighting' && (fight.phase !== 'combat' || objectiveMet(fight)
      || playerSideDefeated(fight))) throw new RangeError('Invalid active encounter');
  if (fight.status !== 'fighting' && fight.phase !== 'complete') throw new RangeError('Invalid terminal encounter');
  if (fight.status === 'win' && !objectiveMet(fight)) throw new RangeError('Invalid victory');
  if (fight.status === 'loss' && !playerSideDefeated(fight)) throw new RangeError('Invalid defeat');
  return fight;
}

export function d20Action(source, action, random = Math.random) {
  validateD20Fight(source);
  if (source.status !== 'fighting' || !action || action.expectedRevision !== source.revision) throw new RangeError('Stale combat action');
  if (source.surrenderOffer === 'offered' && !['acceptSurrender','refuseSurrender','cancel'].includes(action.kind)) {
    throw new RangeError('Respond to the surrender offer first');
  }
  if ([...party(source), ...source.groups].some(actor => actor.pendingCast)
      && !['resolveCast', 'cancelCast'].includes(action.kind)) throw new RangeError('Resolve the pending spell first');
  if (action.kind === 'flee') {
    if (source.opponent.options?.noRetreat) throw new RangeError('Retreat is unavailable for this encounter');
    const performAttack = (fight, attack) => d20Action(fight, attack, random);
    const result = sourceEscape(source, action, performAttack, random)
      ?? (source.opponent.contextRules?.retreat === 'opportunity' ? opportunityRetreat(source, action, performAttack) : null);
    if (result) return validateD20Fight(result);
  }
  const fight = structuredClone(source), event = {kind:action.kind, round:fight.round};
  const adjustments = {getActor:key => actorAt(fight, key), setActor:(key, value) => replaceActor(fight, key, value)};
  while (fight.openingAttacks.length && !actorAt(fight, fight.openingAttacks[0]).hp) fight.openingAttacks.shift();
  const sourceOpening = fight.openingAttacks.length && fight.sourceEntry
    ? fight.opponent.options?.entryOpenings?.[fight.sourceEntry] : null;
  if (sourceOpening?.rangedOnly && action.kind === 'cast') throw new RangeError('The opening requires a ranged attack');
  if (fight.openingAttacks.length && (['attack', 'cast'].includes(action.kind) && action.actor !== fight.openingAttacks[0]
      || ['initiative', 'startTurn', 'round'].includes(action.kind))) throw new RangeError('Resolve the opening attack first');
  if (action.kind === 'cancel' || action.kind === 'flee') {
    fight.status = action.kind === 'cancel' ? 'cancelled' : 'fled'; fight.phase = 'complete';
  } else if (action.kind === 'acceptSurrender' || action.kind === 'refuseSurrender') {
    if (fight.surrenderOffer !== 'offered') throw new RangeError('No surrender offer');
    fight.surrenderOffer = action.kind === 'acceptSurrender' ? 'accepted' : 'refused';
    if (fight.surrenderOffer === 'accepted') {
      fight.status = 'fled';
      fight.phase = 'complete';
    }
  } else if (action.kind === 'attack') {
    const attacker = actorAt(fight, action.actor), target = actorAt(fight, action.target);
    if (!attacker.hp && attacker.zeroRecoveryTurn == null || isDefeated(attacker) || attacker.caged
        || isDefeated(target) || target.untrackedStoryAlly || attacker === target) {
      throw new RangeError('Unavailable combatant');
    }
    if (isD20Enemy(action.actor, attacker) === isD20Enemy(action.target, target)) throw new RangeError('Choose an opposing target');
    if (target.features?.protectedWhilePlayerActive && fight.player.hp > 0) {
      throw new RangeError('This ally cannot be attacked while the player is conscious');
    }
    const attackIndex = combatNumber(action.attackIndex, 0, attacker.attacks.length - 1);
    if (attacker.disabledEncounterAttacks?.includes(attackIndex)) throw new RangeError('This attack is unavailable');
    const attack = attacker.attacks[attackIndex];
    if (attack.freezeLimb && attacker.frozenTarget) throw new RangeError('The minion is already attached');
    const ranged = attack.range != null || attack.ranged === true
      || !action.actor.startsWith('enemy') && fight.opponent.contextRules?.manualRangedAttack && action.rangedAttack === true;
    if (sourceOpening?.rangedOnly && !ranged) throw new RangeError('The opening requires a ranged attack');
    if (attacker.features?.abilityDrain && attacker.abilityDrainReady !== false && !action.opportunity) {
      throw new RangeError('Resolve the required ability drain first');
    }
    if (target.features?.rangedTargetsOnly && !ranged) throw new RangeError('Only ranged attacks can reach this target');
    if (!action.opportunity && attacker.features?.printedTurn &&
        (attacker.printedTurnRound !== fight.round || attacker.printedTurnChoice !== attackIndex)) {
      throw new RangeError('Roll and follow the printed combat action');
    }
    if (attacker.smothering && attacker.features.smother.attackIndices[0] === attackIndex) {
      throw new RangeError('This attack is unavailable while smothering a target');
    }
    const uses = attacker.attackUses?.[attackIndex] ?? 0;
    if (attack.maxUses != null && uses >= attack.maxUses) throw new RangeError('No uses of this attack remain');
    if (attack.recharge != null && attacker.spentRechargeAttacks?.includes(attackIndex)) {
      throw new RangeError('This attack has not recharged');
    }
    if (attack.slotLevel != null && !attacker.spellSlots?.[attack.slotLevel]) throw new RangeError('No spell slot available');
    const requiredOpeningAttack = fight.opponent.options?.openingAttackIndex;
    if (fight.openingAttacks[0] === action.actor && requiredOpeningAttack != null
        && action.attackIndex !== requiredOpeningAttack) throw new RangeError('Choose the printed opening attack');
    if (cannotAct(attacker)) throw new RangeError('Combatant cannot act');
    if (attack.requiredTargetConditions && !attack.requiredTargetConditions.some(name => hasCondition(target, name))) {
      throw new RangeError('Target lacks the required condition');
    }
    if (action.warPriest) {
      if (action.opportunity || !canUseWarPriest(fight,attacker,attack)) throw new RangeError('War Priest is unavailable');
      attacker.warPriestUses = (attacker.warPriestUses ?? 0) + 1;
      attacker.bonusActionRound = fight.round;
    } else if (!action.opportunity && fight.openingAttacks[0] !== action.actor) {
      spendCombatAction(fight, action.actor, attacker, action.attackIndex);
    }
    beforeActorAttack(attacker, target, attack, {opportunity:action.opportunity});
    const formChange = beginAttackedForm(target);
    const usesAttackRoll = attack.kind == null || attack.kind === 'attack';
    if (action.useAdvantageCharge && (!attacker.encounterAdvantageCharges || !usesAttackRoll)) throw new RangeError('No applicable advantage charge');
    if (attack.range != null || attack.reach != null) {
      combatNumber(action.distance);
      if (action.distance > (attack.longRange ?? attack.range ?? attack.reach)) throw new RangeError('Target is out of range');
    }
    const storyAllyIndex = action.actor.startsWith('enemy') && action.target === 'player'
      ? fight.companions.findIndex(item => item.untrackedStoryAlly) : -1;
    const diverted = storyAllyIndex >= 0 && (action.coinToss ?? (random() < 0.5 ? 'heads' : 'tails')) === 'tails';
    const printed = sourceAttackContext(attacker, target, attack, action, random);
    const gibbering = !action.actor.startsWith('enemy') && fight.groups
      .find(enemy => enemy.hp && !enemy.withdrawn && enemy.features?.gibbering)?.features.gibbering;
    if (gibbering && usesAttackRoll && (attacker.gibberingPassed ?? 0) < gibbering.successes) {
      const check = actorSave(attacker,'wis',gibbering.dc,{dice:action.gibberingDice,random});
      if (check.success) attacker.gibberingPassed = (attacker.gibberingPassed ?? 0) + 1;
      else printed.disadvantage = true;
      printed.events.push({kind:'gibbering',check});
    }
    if (printed.awareness != null) {
      attacker.sourceAttackAwareness ??= {};
      attacker.sourceAttackAwareness[action.target] = printed.awareness;
    }
    const curse = target.conditions.some(condition => condition.hexbladeSource === action.actor)
      ? attacker.features?.hexbladeCurse : null;
    const chargeBonus = usesAttackRoll && !ranged && !action.opportunity ? attacker.combatChargeAttackBonus ?? 0 : 0;
    let hit, save, reaction;
    if (diverted) hit = {hit:false,critical:false,rolls:[],reason:'storyAllyTarget'};
    else if (printed.automaticMiss) hit = {hit:false, critical:false, rolls:[], reason:'targetLocation'};
    else if (attack.kind === 'save') {
      save = actorSave(target, attack.save.ability, attack.save.dc,
        {dice:action.saveDice, magical:attack.magical, advantage:printed.targetSaveAdvantage, random});
      hit = {hit:!save.success, critical:false};
    } else if (attack.kind === 'automatic') {
      hit = {hit:true, critical:false, rolls:[]};
    } else {
      const modifiers = attackConditions(attacker, target, action);
      const ac = armorClass(target);
      const bonus = attack.bonus + printed.bonusAdjustment + chargeBonus + blessingBonus(attacker,random,action.blessDie)
        - (attacker.encounterAttackPenalty?.amount ?? 0);
      hit = rollAttack(bonus, ac, {criticalThreshold:Math.min(attacker.criticalThreshold ?? 20,curse?.criticalThreshold ?? 20),
        advantage:Boolean(action.advantage || attack.advantage || printed.advantage || modifiers.advantage || target.martialFuryActive || target.exposedByAttack || action.useAdvantageCharge
        || attacker.nextAttackAdvantage || attacker.frozenTarget === action.target
        || attacker.martialFuryActive && attacker.features?.martialFury?.attackAdvantage && !action.opportunity
        || fight.openingAttacks[0] === action.actor && (sourceOpening?.advantage || fight.opponent.options?.openingAttackAdvantage)),
        disadvantage:Boolean(action.disadvantage || attack.disadvantage || printed.disadvantage || modifiers.disadvantage || attack.range != null
          && (action.distance > attack.range || action.distance <= 5 && !cannotAct(target))
          || attacker.nextAttackDisadvantage || attacker.openingActionDisadvantage), dice:action.dice, random});
      const guidedStrike = attacker.features?.guidedStrike;
      if (action.useGuidedStrike && guidedStrike && !attacker.guidedStrikeUsed && !hit.hit
          && hit.natural !== 1 && hit.total + guidedStrike >= ac) {
        hit.total += guidedStrike;
        hit.hit = true;
        attacker.guidedStrikeUsed = true;
        event.guidedStrike = true;
      }
      reaction = printedArmorReaction(fight,action,hit,ranged,ac,target);
      if (hit.hit && modifiers.criticalOnHit) hit.critical = true;
    }
    event.actor = action.actor; event.target = action.target; event.attack = attack.name; event.check = hit; event.damage = [];
    if (target.features?.defeatedByDispel && action.actor === 'player') {
      fight.successfulDispelStrike = hit.hit && usesAttackRoll ? {target:action.target,round:fight.round} : null;
    }
    event.effects = formChange ? [{...formChange, actor:action.target}, ...printed.events] : printed.events;
    if (storyAllyIndex >= 0) event.effects.push({kind:'allyCoinToss',target:diverted ? 'ally'+storyAllyIndex : 'player'});
    if (diverted) event.target = 'ally'+storyAllyIndex;
    if (reaction) event.effects.push(reaction);
    if (event.guidedStrike) event.effects.push({kind:'guidedStrike',actor:action.actor});
    if (action.warPriest) event.effects.push({kind:'warPriest',actor:action.actor});
    if (save) event.save = save;
    if (hit.hit || save?.success && attack.halfOnSave) {
      const rule = fight.opponent.contextRules?.weaponDamage;
      const weaponHit = usesAttackRoll;
      const doubleTotal = weaponHit && hit.critical && rule?.critical === 'double-total';
      const rolled = attack.damage.map((part, index) => {
        const weakened = index === 0 && attack.weakenedAtHp && attacker.hp < attack.weakenedAtHp.below;
        const formula = weakened ? attack.weakenedAtHp.formula : part.formula;
        const fixed = action.actor.startsWith('enemy') && fight.opponent.contextRules?.printedEnemyDamage
          && !hit.critical && !weakened && part.fixed != null && !action.rollEnemyDamage && action.damageDice?.[index] == null;
        const roll = fixed ? {amount:part.fixed, rolls:[], fixed:true} :
          rollDamage(formula, {critical:hit.critical && !doubleTotal && !part.save, random, dice:action.damageDice?.[index],
            rerollBelow:index === 0 && action.rerollLowDamage !== false ? attack.rerollDamageBelow : undefined,
            rerollDice:action.rerollDamageDice?.[index]});
        const penalty = index === 0 ? combatNumber(attack.damagePenalty ?? 0, 0, 1000) : 0;
        const curseDamage = index === 0 ? curse?.damageBonus ?? 0 : 0;
        return {...part, roll, amount:Math.max(0, roll.amount - penalty + curseDamage)};
      });
      const smite = printedSmite(attacker,target,action,attack,hit,random);
      if (smite) {
        rolled.push(smite);
        event.effects.push({kind:'printedSmite',amount:smite.amount,current:attacker.printedSmiteRemaining});
      }
      const sneakTurn = action.opportunity ? fight.activeTurn : null;
      const sneakKey = sneakTurn ?? fight.round;
      if (attack.sneakAttack && hit.hit && attacker.lastSneakAttack !== sneakKey &&
          (hit.mode === 'advantage' || attacker.features?.sneakAttackWithAdjacentAlly
            && action.adjacentAlly && hit.mode !== 'disadvantage')) {
        const roll = rollDamage(attack.sneakAttack,{critical:hit.critical,random});
        rolled.push({type:attack.damage[0].type,roll,amount:roll.amount});
        event.effects.push({kind:'sneakAttack',amount:roll.amount});
        attacker.lastSneakAttack = sneakKey;
      }
      if (weaponHit && rule?.minimumOnHit && rolled.length && rolled.every(part => part.amount === 0)) {
        rolled[0].amount = combatNumber(rule.minimumOnHit, 1);
      }
      for (const [index, part] of rolled.entries()) {
        const partSave = part.save && actorSave(target, part.save.ability, part.save.dc,
          {dice:action.damageSaveDice?.[index], magical:attack.magical, random});
        const rolledAmount = doubleTotal && !part.save ? part.amount * 2 : part.amount;
        const evasionSave = target.features?.evasion && (partSave && part.save.ability === 'dex' && part.save.halfOnSuccess
          ? partSave : save && attack.save.ability === 'dex' && attack.halfOnSave ? save : null);
        const adjusted = evasionSave ? (evasionSave.success ? 0 : Math.floor(rolledAmount / 2))
          : partSave?.success ? (part.save.halfOnSuccess ? Math.floor(rolledAmount / 2) : 0)
            : save?.success ? Math.floor(rolledAmount / 2) : rolledAmount;
        const result = mitigateDamage(adjusted,part.type,activeDefenses(target),
          {magical:part.magical ?? attack.magical ?? false, silvered:attack.silvered ?? false,
            ranged:Boolean(ranged)});
        event.damage.push({...result, type:part.type, roll:part.roll, ...(partSave ? {save:partSave} : {})});
      }
      const damage = event.damage.reduce((sum, part) => sum + part.amount, 0);
      const shield = printedDamageShield(target, damage);
      if (shield) {
        hit.hit = false;
        for (const part of event.damage) part.amount = 0;
        event.effects.push({...shield,target:action.target});
      }
      const amount = shield ? 0 : damage;
      const damaged = resolveDamageFeatures(target, amount, {critical:hit.critical,
        radiant:event.damage.some(part => part.type === 'radiant' && part.amount > 0),
        damageTypes:event.damage.filter(part => part.amount > 0).map(part => part.type), dice:action.featureDice, random});
      const structuredAttack = {...attack,effects:attack.effects.map(effect => effect.condition?.endsAfterSourceTurn
        ? {...effect,condition:{...effect.condition,expiresOnSourceEnd:action.actor,sourceEndTurn:(attacker.turn ?? 0)+1}} : effect)};
      const effects = hit.hit ? resolveHitEffects(damaged.actor, structuredAttack, amount,
        {dice:action.effectDice, damageSaves:event.damage.map(part => part.save),
          initialSaveResolved:Boolean(save), random}) : {actor:damaged.actor, events:[]};
      let recipient = effects.actor;
      event.amount = amount;
      event.effects.push(...damaged.events, ...effects.events);
      const rend = attacker.features?.rendOnKnockdown;
      if (rend && !ranged && fight.round !== attacker.rendRound
          && effects.events.some(effect => effect.condition === 'prone' && effect.applied)) {
        const roll = rollDamage(rend.formula, {random});
        const damage = mitigateDamage(roll.amount, rend.type, activeDefenses(recipient));
        const result = resolveDamageFeatures(recipient, damage.amount, {damageTypes:[rend.type], random});
        recipient = result.actor;
        attacker.rendRound = fight.round;
        event.damage.push({...damage,type:rend.type,roll});
        event.amount += damage.amount;
        event.effects.push({kind:'rendOnKnockdown',amount:damage.amount}, ...result.events);
      }
      replaceActor(fight, action.target, recipient);
      if (!shield && attack.disintegratesAtZero && recipient.hp === 0) {
        actorAt(fight, action.target).dead = true; event.disintegrated = true;
      }
    } else event.amount = 0;
    if (attack.maxUses != null) {
      attacker.attackUses ??= {};
      attacker.attackUses[attackIndex] = uses + 1;
    }
    if (attack.recharge != null) (attacker.spentRechargeAttacks ??= []).push(attackIndex);
    if (attack.slotLevel != null) attacker.spellSlots[attack.slotLevel]--;
    if (attack.sacrificesAttacker) {
      attacker.hp = 0;
      attacker.dead = true;
      event.effects.push({kind:'sacrificedAttacker',actor:action.actor});
    }
    if (!action.opportunity && attacker.features?.printedTurn) attacker.printedTurnChoice = null;
    if (usesAttackRoll) attacker.nextAttackAdvantage = false;
    sourceAttackEffects(fight, action, attack, event, adjustments, random);
    attacker.conditions = attacker.conditions.filter(item => !item.endsOnAttackOrCast
      && !(attacker.features?.invisibilityEndsOnAttack && item.name === 'invisible'));
    if (usesAttackRoll) attacker.nextAttackDisadvantage = false;
    if (chargeBonus) delete attacker.combatChargeAttackBonus;
    delete attacker.openingActionDisadvantage;
    if (action.useAdvantageCharge) attacker.encounterAdvantageCharges--;
    if (fight.openingAttacks[0] === action.actor) fight.openingAttacks.shift();
    const aftermath = afterActorAttack(attacker, attack, {roll:action.tacticsRoll, opportunity:action.opportunity, random});
    replaceActor(fight, action.actor, aftermath.actor); event.effects = [...(event.effects ?? []), ...aftermath.events];
  } else if (action.kind === 'escapeCage') {
    const actor = actorAt(fight, action.actor);
    if (!actor.caged || isDefeated(actor) || cannotAct(actor)) throw new RangeError('Cage check is unavailable');
    spendCombatAction(fight, action.actor, actor);
    const dc = combatNumber(actor.features.cageEscape.dc,1,30);
    const check = rollCheck(actor.abilities.str,{dice:action.dice,random});
    if (check.total >= dc) delete actor.caged;
    Object.assign(event,{actor:action.actor,check:{...check, success:!actor.caged}});
  } else if (action.kind === 'deathSave') {
    if (!hasDeathSaves(fight) || !/^(?:player|ally\d+)$/.test(action.actor)) throw new RangeError('Death save is unavailable');
    const actor = actorAt(fight, action.actor);
    if (actor.hp || !actor.maxHp || actor.dead || actor.features?.protectedWhilePlayerActive || actor.deathSaves?.successes === 3) {
      throw new RangeError('Death save is unavailable');
    }
    const check = rollCheck(0, {dice:action.dice, random});
    const progress = actor.deathSaves ?? {successes:0, failures:0};
    if (check.natural === 20) {
      actor.hp = 1;
      delete actor.deathSaves;
    } else {
      if (check.natural >= 10) progress.successes++;
      else progress.failures = Math.min(3, progress.failures + (check.natural === 1 ? 2 : 1));
      actor.deathSaves = progress;
      if (progress.failures >= 3) actor.dead = true;
    }
    Object.assign(event, {actor:action.actor, check:{...check, success:check.natural >= 10}});
  } else if (action.kind === 'encounterAttackPenaltySave') {
    const rule = fight.opponent.options?.attackPenaltySave;
    const player = fight.player;
    const penalty = player.encounterAttackPenalty;
    if (!rule || !player.hp || (penalty ? (player.turn ?? 0) < penalty.retryTurn : fight.attackPenaltyChecked)) {
      throw new RangeError('Encounter save is unavailable');
    }
    event.actor = 'player';
    event.check = actorSave(player, rule.ability, rule.dc, {dice:action.dice, random});
    fight.attackPenaltyChecked = true;
    if (event.check.success) delete player.encounterAttackPenalty;
    else player.encounterAttackPenalty = {
      amount: combatNumber(rule.amount, 1, 100),
      retryTurn: (player.turn ?? 0) + (penalty ? 1 : 2),
    };
  } else if (action.kind === 'save' || action.kind === 'check') {
    const actor = actorAt(fight, action.actor);
    if (!actor.hp || !ABILITIES.includes(action.ability)) throw new RangeError('Invalid combat check');
    event.actor = action.actor; event.ability = action.ability;
    const options = {advantage:action.advantage, disadvantage:Boolean(action.disadvantage || actor.openingActionDisadvantage || hasCondition(actor, 'confused') || hasCondition(actor, 'hindered')
      || action.kind === 'check' && hasCondition(actor, 'poisoned')), dice:action.dice, magical:action.magical, random};
    const dc = action.dc ?? fight.opponent.contextRules?.abilityDcDefault;
    if (action.kind === 'save') event.check = actorSave(actor, action.ability, dc, options);
    else {
      if (cannotAct(actor)) throw new RangeError('Combatant cannot act');
      event.check = rollSave(actor.abilities[action.ability], combatNumber(dc, 0, 1000), options);
    }
    if (action.kind === 'check') delete actor.openingActionDisadvantage;
  } else if (ADJUSTMENTS.includes(action.kind)) {
    Object.assign(event, applyCombatAdjustment(adjustments, action, random));
  } else if (action.kind === 'cast') {
    const actor = actorAt(fight, action.actor);
    if (!actor.hp || cannotAct(actor) || actor.sourceMergedUntilRound != null) throw new RangeError('Combatant cannot cast');
    spendCombatAction(fight, action.actor, actor);
    const result = fight.opponent.contextRules?.spellSource === 'items'
      ? beginItemCast(actor, action.itemIndex, action.freeHand)
      : beginCast(actor, action.spell, action.level);
    replaceActor(fight, action.actor, result.actor);
    Object.assign(event, result.event, {actor:action.actor});
  } else if (action.kind === 'resolveCast' || action.kind === 'cancelCast') {
    const actor = actorAt(fight, action.actor), cancelled = action.kind === 'cancelCast';
    if (!Array.isArray(action.results) || action.results.length > 100 || cancelled && action.results.length) throw new RangeError('Invalid spell results');
    const result = finishCast(actor, {cancel:cancelled, note:action.note});
    if (cancelled) restoreCombatAction(fight, result.actor);
    else result.actor.conditions = result.actor.conditions.filter(item => !item.endsOnAttackOrCast);
    replaceActor(fight, action.actor, result.actor);
    const reflectors = action.attackSpell && !cancelled ? action.results.flatMap(part => {
      const target = actorAt(fight,part.target);
      return target.features?.reflectSpell && part.target !== action.actor ? [[part.target,structuredClone(target)]] : [];
    }) : [];
    const beforeReflections = new Map(reflectors);
    const effects = action.results.map(part => applyCombatAdjustment(adjustments, part, random));
    if (!cancelled) effects.push(...reflectResolvedCast(fight,action.actor,beforeReflections,effects,action,adjustments,random));
    if (!cancelled && fight.openingAttacks[0] === action.actor) fight.openingAttacks.shift();
    Object.assign(event, result.event, {actor:action.actor, effects});
  } else if (action.kind === 'encounterAsset') {
    if (!action.target?.startsWith('enemy')) throw new RangeError('Choose an opposing target');
    event.target = action.target;
    Object.assign(event, useEncounterAsset(actorAt(fight, action.target), action.asset));
  } else if (action.kind === 'combatItem') {
    const actor = actorAt(fight, action.actor);
    if (!fight.opponent.contextRules?.actionAllowance || !actor.hp || cannotAct(actor)
        || !['potion','equipment'].includes(action.source)) throw new RangeError('Item action unavailable');
    spendCombatAction(fight, action.actor, actor);
    event.actor = action.actor;
    event.source = action.source;
    event.note = name(action.note);
    if (action.source === 'potion') {
      const roll = rollDamage(action.formula, {random, dice:action.damageDice});
      const healed = healDamage(actor, roll.amount);
      event.amount = healed.hp - actor.hp;
      replaceActor(fight, action.actor, healed);
    } else if (action.armorClass != null) {
      actor.ac = combatNumber(action.armorClass, 0, 1000);
    }
  } else if (action.kind === 'startTurn') {
    const actor = actorAt(fight, action.actor);
    if (actor.awaitingReinforcement || actor.arrivalRound != null) throw new RangeError('Combatant has not joined the encounter');
    if (fight.opponent.contextRules?.actionAllowance || actor.features?.martialFury?.rechargeAtTurnStart || actor.features?.zeroHpRecovery || actor.features?.abilityDrain || actor.features?.turnInvisibility
        || action.actor === 'player' && fight.opponent.options?.attackPenaltySave) {
      if (actor.sourceStartRound === fight.round) throw new RangeError('This turn already started');
      actor.sourceStartRound = fight.round;
    }
    const result = startActorTurn(actor, {roll:action.roll, rechargeRolls:action.rechargeRolls, conditionDice:action.conditionDice, random});
    if (fight.opponent.contextRules?.trackTurns) fight.activeTurn = `${fight.round}:${action.actor}:${result.actor.turn}`;
    if (result.events.some(entry => entry.kind === 'secondWind')) result.actor.bonusActionRound = fight.round;
    const printed = sourceTurnEffects(fight, action.actor, result.actor, action, random);
    replaceActor(fight, action.actor, printed.actor); event.actor = action.actor; event.effects = [...result.events, ...printed.events];
    for (const combatant of [...party(fight),...fight.groups]) {
      combatant.conditions = combatant.conditions.filter(item => item.expiresOnSourceStart !== action.actor);
    }
    event.effects.push(...summonReinforcements(fight, action.actor, printed.actor, {...action, random}));
  } else if (action.kind === 'breakSummoningBond') {
    breakSummoningBond(fight, action);
    event.actor = action.actor;
  } else if (action.kind === 'hexbladeCurse') {
    const actor = actorAt(fight,action.actor), target = actorAt(fight,action.target);
    const rule = actor.features?.hexbladeCurse;
    if (!rule || actor.hexbladeCurseUsed || actor.bonusActionRound === fight.round || !actor.hp || actor.withdrawn || cannotAct(actor)
        || isDefeated(target) || action.actor.startsWith('enemy') === action.target.startsWith('enemy')
        || combatNumber(action.distance) > rule.range) throw new RangeError('Hexblade’s Curse is unavailable');
    const cursed = addCondition(target,{name:'cursed',remainingTurns:rule.duration,hexbladeSource:action.actor});
    replaceActor(fight,action.target,cursed.actor);
    actor.hexbladeCurseUsed = true;
    actor.bonusActionRound = fight.round;
    Object.assign(event,{actor:action.actor,target:action.target});
  } else if (action.kind === 'actionSurge') {
    const actor = actorAt(fight,action.actor);
    if (!actor.features?.actionSurge || actor.actionSurgeUsed || !actor.hp || actor.withdrawn
        || cannotAct(actor)) throw new RangeError('Action Surge is unavailable');
    actor.actionSurgeUsed = true;
    actor.actionSurgeRound = fight.round;
    event.actor = action.actor;
  } else if (PRINTED_HEALING_ACTIONS.includes(action.kind)) {
    Object.assign(event, {actor:action.actor,target:action.kind === 'layOnHands' ? action.target : undefined},
      resolvePrintedHealing(fight,action,adjustments,random));
  } else if (action.kind === 'dispelOpponent') {
    const target = actorAt(fight,action.target);
    const strike = fight.successfulDispelStrike;
    if (action.actor !== 'player' || !target.features?.defeatedByDispel || !strike
        || strike.target !== action.target || strike.round !== fight.round) throw new RangeError('A successful attack is required to dispel');
    target.withdrawn = true;
    event.actor = action.actor;
    event.target = action.target;
  } else if (SOURCE_ACTIONS.includes(action.kind)) {
    Object.assign(event, {actor:action.actor, target:action.target}, sourceEnvironmentalAction(fight, action, adjustments, random));
  } else if (SOURCE_SPELL_ACTIONS.includes(action.kind)) {
    Object.assign(event, {actor:action.actor, target:action.target}, sourceSpellAction(fight, action, adjustments, random));
  } else if (action.kind === 'selectAttack') {
    const actor = actorAt(fight, action.actor), target = actorAt(fight, action.target);
    if (actor.features?.printedTurn) Object.assign(event,selectPrintedTurn(actor,fight,action,random));
    else event.selection = selectActorAttack(actor, target, {distance:action.distance, roll:action.roll, rayRoll:action.rayRoll, random});
    event.actor = action.actor; event.target = action.target;
  } else if (action.kind === 'escape') {
    const result = attemptEscape(actorAt(fight, action.actor), action.index, {dice:action.dice, random});
    replaceActor(fight, action.actor, result.actor); Object.assign(event, result.event, {actor:action.actor});
  } else if (action.kind === 'webDamage') {
    const result = damageWeb(actorAt(fight, action.target), action.index, action.amount, action.type,
      {magical:action.magical ?? false, silvered:action.silvered ?? false, attack:action.isAttack ?? true});
    replaceActor(fight, action.target, result.actor); Object.assign(event, result.event, {target:action.target});
  } else if (action.kind === 'arenaGore' || action.kind === 'boneFloor') {
    const result = encounterHazard(fight, actorAt(fight, action.actor), action.kind, {roll:action.roll, dice:action.dice, random});
    replaceActor(fight, action.actor, result.actor); Object.assign(event, result.event, {actor:action.actor});
    if (result.arenaGoreRound != null) fight.arenaGoreRound = result.arenaGoreRound;
  } else if (action.kind === 'consumeLife') {
    if (action.actor.startsWith('enemy') === action.target.startsWith('enemy')) throw new RangeError('Choose an opposing target');
    const result = consumeLife(actorAt(fight, action.actor), actorAt(fight, action.target), {distance:action.distance, dice:action.dice, random});
    replaceActor(fight, action.actor, result.attacker); replaceActor(fight, action.target, result.target);
    Object.assign(event, result.event, {actor:action.actor, target:action.target});
  } else if (action.kind === 'endTurn') {
    const target = actorAt(fight, action.actor); event.actor = action.actor;
    const result = endActorTurn(target, {dice:action.dice, random}); replaceActor(fight, action.actor, result.actor);
    event.effects = result.events;
    finishFrozenLimbTurn(action,event,adjustments,random);
    const withdrawal = endSourceTurn(target);
    if (withdrawal) event.effects.push({...withdrawal,actor:action.actor});
    for (const combatant of [...party(fight),...fight.groups]) {
      combatant.conditions = combatant.conditions.filter(item => item.expiresOnSourceEnd !== action.actor || (target.turn ?? 0) < item.sourceEndTurn);
    }
  } else if (action.kind === 'initiative') {
    const allies = [['player', fight.player], ...fight.companions.map((actor, i) => ['ally'+i, actor])];
    const enemies = fight.groups.map((actor, i) => ['enemy'+i, actor]);
    if (fight.opponent.contextRules?.initiative === 'party-first') {
      const order = fight.protagonistSurprised && fight.round === 0 ? [...enemies, ...allies] : [...allies, ...enemies];
      event.order = order.filter(([, actor]) => actor.hp && !actor.withdrawn).map(([key]) => ({key}));
    } else {
      const shared = fight.opponent.options?.sharedEnemyInitiative;
      let sharedCheck;
      event.order = [...allies, ...enemies].filter(([, actor]) => actor.hp && !actor.withdrawn).map(([key, actor], i) => {
        const roll = () => rollCheck(actor.initiativeBonus ?? actor.abilities.dex, {random, dice:action.dice?.[i]});
        const sharesRoll = key.startsWith('enemy') && (shared === true || Array.isArray(shared) && shared.includes(actor.key));
        const check = sharesRoll ? (sharedCheck ??= roll()) : roll();
        return {key, check};
      }).sort((a, b) => b.check.total - a.check.total);
    }
  } else if (action.kind === 'round') {
    fight.round++; event.round = fight.round;
    delete fight.activeTurn;
    event.effects = [...fight.companions.map((actor, i) => ['ally'+i, actor]),
      ...fight.groups.map((actor, i) => ['enemy'+i, actor])].flatMap(([key, actor]) => {
      if (actor.arrivalRound == null || fight.round < actor.arrivalRound) return [];
      delete actor.arrivalRound;
      delete actor.withdrawn;
      return [{kind:'reinforcement',actor:key}];
    });
  } else throw new RangeError('Unknown combat action');
  sourceDamageTransitions(source, fight, event, random);
  resolveEncounterSupport(fight, event);
  resolveGroupMorale(fight, source, event, random);
  releaseFrozenLimbs(fight, adjustments);
  if (action.kind === 'startTurn') recurringEnemyTurn(fight, action.actor, event, normalizeD20Actor, random);
  if (hasDeathSaves(fight)) for (const actor of party(fight)) if (actor.hp) delete actor.deathSaves;
  terminal(fight); fight.revision++; fight.events = [...fight.events.slice(-99), event];
  return validateD20Fight(fight);
}
