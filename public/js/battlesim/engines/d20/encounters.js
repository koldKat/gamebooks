// Apply database-defined encounter openings, hazards, and limited combat boons.
import {combatNumber, rollDie, rollCheck} from './dice.js';
import {healDamage, isDefeated, mitigateDamage} from './damage.js';
import {addCondition, actorSave, cannotAct, hasCondition, resolveDamageFeatures} from './effects.js';
import {combatActionsRemaining} from './action-allowance.js';

export function prepareD20Encounter(fight, setup = {}) {
  const options = fight.opponent.options ?? {}, rules = fight.opponent.contextRules ?? {};
  fight.openingAttacks = [];
  for (const actor of [...fight.companions, ...fight.groups]) {
    if (actor.arrivalRound != null) {
      combatNumber(actor.arrivalRound,1,100);
      actor.withdrawn = true;
    }
    if (actor.features?.cageEscape) actor.caged = true;
  }
  if (options.enemiesPerRound != null) {
    const rate = combatNumber(options.enemiesPerRound,1,30);
    for (const [index, actor] of fight.groups.entries()) {
      if (index < rate) continue;
      actor.arrivalRound = Math.floor(index/rate);
      actor.withdrawn = true;
    }
  }
  for (const actor of fight.groups) if (actor.features?.focusedRecovery) {
    actor.conditions = addCondition(actor,{name:'focusedRecovery',concentrationMinimum:10}).actor.conditions;
  }
  const openingDamage = options.startingPlayerDamage;
  if (openingDamage) {
    const damage = mitigateDamage(openingDamage.amount, openingDamage.type, fight.player.defenses, {attack:false});
    const wounded = resolveDamageFeatures(fight.player, damage.amount, {damageTypes:[openingDamage.type]});
    Object.assign(fight.player, wounded.actor);
    fight.events.push({kind:'damage', target:'player', amount:damage.amount, effects:wounded.events});
  }
  if (rules.initiative === 'party-first') {
    fight.protagonistSurprised = options.protagonistSurprised === true || setup.protagonistSurprised === true;
  }
  for (const actor of [fight.player, ...fight.companions]) actor.encounterAdvantageCharges = 0;
  if (options.openingDisadvantageOnFailedDexteritySave && setup.failedDexteritySave === true) {
    fight.player.openingActionDisadvantage = true;
  }
  if (options.quicksand) {
    if (!rules.quicksand) throw new RangeError('Missing quicksand rule');
    Object.assign(fight.player, addCondition(fight.player, {name:'quicksand', escape:rules.quicksand}).actor);
  }
  if (options.enemyOpeningAttack || options.enemyOpeningAttackIfFailedDexteritySave && setup.failedDexteritySave === true) {
    fight.openingAttacks = fight.groups.map((_, index) => 'enemy'+index);
  }
  if (options.readyAttack && setup.readiedAttack !== false) fight.openingAttacks.push('player');
  if (options.openingOrder) fight.openingAttacks = [...options.openingOrder];
  if (setup.sourceEntry) {
    const entry = String(setup.sourceEntry);
    const opening = Object.hasOwn(options.entryOpenings ?? {}, entry) && options.entryOpenings[entry];
    if (!opening) throw new RangeError('Unknown encounter opening');
    fight.sourceEntry = entry;
    fight.sourceOpeningResolved = setup.sourceOpeningResolved === true;
    if (!fight.sourceOpeningResolved) {
      fight.openingAttacks = opening.actor === 'allEnemies'
        ? fight.groups.flatMap((actor,index) => isDefeated(actor) ? [] : ['enemy'+index])
        : [opening.actor];
    }
  }
  if (options.openingPlayerCondition) {
    Object.assign(fight.player, addCondition(fight.player, options.openingPlayerCondition).actor);
  }
  if (options.reinforcement) {
    const {summoner, arrives} = options.reinforcement;
    const pending = fight.groups.filter(actor => actor.key === arrives);
    if (summoner === arrives || !fight.groups.some(actor => actor.key === summoner) || !pending.length) {
      throw new RangeError('Invalid encounter reinforcement');
    }
    for (const actor of pending) {
      actor.awaitingReinforcement = true;
      actor.withdrawn = true;
    }
  }
  if (options.advantagedAttacks != null) fight.player.encounterAdvantageCharges = combatNumber(options.advantagedAttacks, 0, 100);
  fight.arenaGoreRound = null;
  if (options.initialPoisonTurns) Object.assign(fight.player,
    addCondition(fight.player, {name:'poisoned', remainingTurns:combatNumber(options.initialPoisonTurns, 1, 100)}).actor);
  if (options.previousDamageEntryRequired) {
    const amount = combatNumber(setup.priorEnemyDamage ?? 0);
    const enemy = fight.groups[0];
    Object.assign(enemy, resolveDamageFeatures(enemy, amount).actor);
    if (enemy.hp <= (enemy.features?.withdrawAtOrBelow ?? -1)) {
      enemy.withdrawn = true;
      fight.events.push({kind:'enemyWithdrew',actor:'enemy0'});
    }
  }
  if (setup.corrosionAlreadyResolved === true) fight.sourceCorrosionResolved = true;
  return fight;
}

export function summonReinforcements(fight, key, actor, {summonRoll, summonDelayRoll, random = Math.random} = {}) {
  const source = fight.opponent.options?.reinforcement;
  if (!source || !key.startsWith('enemy') || source.summoner !== actor.key || actor.turn !== 1
      || isDefeated(actor) || cannotAct(actor)) return [];
  const pending = fight.groups.filter(enemy => enemy.awaitingReinforcement);
  if (!pending.length) return [];
  const roll = source.chance == null ? null : combatNumber(summonRoll ?? rollDie(100, random), 1, 100);
  const summoned = roll == null || roll <= combatNumber(source.chance, 1, 100);
  const delay = summoned && source.delayDie != null
    ? combatNumber(summonDelayRoll ?? rollDie(source.delayDie, random), 1, source.delayDie) - 1
    : 0;
  return fight.groups.flatMap((enemy, index) => {
    if (!enemy.awaitingReinforcement) return [];
    delete enemy.awaitingReinforcement;
    if (!summoned) return [];
    if (delay) {
      enemy.arrivalRound = fight.round + delay;
      return [];
    }
    delete enemy.withdrawn;
    return [{kind:'reinforcement', actor:'enemy'+index}];
  });
}

export function recurringEnemyTurn(fight, actorKey, event, createActor, random) {
  const rule = fight.opponent.options?.recurringEnemies;
  if (!rule || fight.summoningBondBroken || fight.spawnedEnemiesRound === fight.round) return;
  const leader = fight.groups.find(actor => actor.key === rule.leader);
  const minions = fight.groups.filter(actor => actor.key === rule.minion && !isDefeated(actor));
  const active = /^enemy\d+$/.test(actorKey) ? fight.groups[Number(actorKey.slice(5))] : null;
  if (!leader || isDefeated(leader) || !active || isDefeated(active)
      || (active.key !== rule.minion && (minions.length || active !== leader))) return;
  const profile = fight.opponent.profiles.find(actor => actor.key === rule.minion);
  const rate = combatNumber(rule.byPartySize?.[fight.opponent.partySize] ?? rule.rate, 1, 10);
  for (let i = 0; i < rate; i++) {
    const reusable = fight.groups.findIndex(actor => actor.key === rule.minion && isDefeated(actor));
    const index = reusable >= 0 ? reusable : fight.groups.length;
    if (index >= 30) break;
    fight.groups[index] = createActor({...profile, count:1});
    event.effects.push({kind:'reinforcement', actor:'enemy'+index, roll:rollDie(rule.distanceDie, random)});
  }
  fight.spawnedEnemiesRound = fight.round;
}

export function breakSummoningBond(fight, action) {
  const rule = fight.opponent.options?.recurringEnemies;
  const player = fight.player;
  if (!rule || !fight.hasSummoningToken || fight.summoningBondBroken || action.actor !== 'player'
      || action.outsideSilence !== true || !player.hp || cannotAct(player) || fight.openingAttacks.length
      || player.actionRound === fight.round && player.actionsSpent > 0
      || !fight.groups.some(actor => actor.key === rule.leader && !isDefeated(actor))) {
    throw new RangeError('Cannot break the summoning bond');
  }
  const remaining = combatActionsRemaining(fight, 'player', player);
  if (remaining != null) Object.assign(player,{actionRound:fight.round, actionsSpent:remaining, attacksSpent:{}});
  fight.summoningBondBroken = true;
  for (const actor of fight.groups) {
    if (actor.key === rule.leader) actor.disabledEncounterAttacks = [rule.bondAttack];
    if (actor.key === rule.minion && !isDefeated(actor)) actor.friendlyToParty = true;
  }
}

export function resolveEncounterSupport(fight, event) {
  const options = fight.opponent.options;
  const recurring = options?.recurringEnemies;
  const delayed = options?.conditionalArrivals;
  const rule = recurring ?? delayed;
  if (!rule?.leader || fight.groups.some(actor => actor.key === rule.leader && !isDefeated(actor))) return;
  const support = recurring?.minion ?? delayed.profile.key;
  for (const [index, actor] of fight.groups.entries()) {
    if (actor.key !== support || isDefeated(actor) && actor.arrivalRound == null) continue;
    delete actor.arrivalRound;
    actor.withdrawn = true;
    (event.effects ??= []).push({kind:recurring ? 'minionCollapsed' : 'enemyWithdrew', actor:'enemy'+index});
  }
}

export function resolveGroupMorale(fight, before, event, random) {
  const rule = fight.opponent.options?.groupMorale;
  if (!rule || fight.groupMoraleChecked) return;
  const survivors = fight.groups.filter(actor => actor.key === rule.actor && !isDefeated(actor));
  if (!survivors.length || !fight.groups.some((actor,index) => actor.key === rule.actor && !actor.hp && before.groups[index].hp)) return;
  const check = actorSave(survivors[0],rule.ability,rule.dc,{random});
  fight.groupMoraleChecked = true;
  (event.effects ??= []).push({kind:check.success ? 'groupStands' : 'groupFlees', check});
  if (!check.success) for (const actor of survivors) actor.withdrawn = true;
}

export function encounterHazard(fight, actor, kind, {roll, dice, random = Math.random} = {}) {
  if (!actor.hp || kind === 'boneFloor' && cannotAct(actor)) throw new RangeError('Combatant cannot act');
  if (kind === 'arenaGore') {
    const rule = fight.opponent.contextRules?.arena;
    if (!fight.opponent.options?.arenaGore || !rule || fight.arenaGoreRound === fight.round) throw new RangeError('Arena hazard unavailable');
    const value = roll == null ? rollDie(rule.goreRoll.sides, random) : combatNumber(roll, 1, rule.goreRoll.sides);
    const result = structuredClone(actor), event = {kind, roll:value, damage:0};
    if (value > rule.goreRoll.above) {
      const check = actorSave(result, rule.goreSave.ability, rule.goreSave.dc, {dice, random}); event.check = check;
      if (!check.success) {
        const damage = mitigateDamage(rule.goreDamage.amount, rule.goreDamage.type, result.defenses, {attack:false});
        const injured = resolveDamageFeatures(result, damage.amount, {random}); Object.assign(result, injured.actor);
        event.damage = damage.amount; event.effects = injured.events;
        if (rule.nextAttackDisadvantageOnFailedSave) result.nextAttackDisadvantage = true;
      }
    }
    return {actor:result, event, arenaGoreRound:fight.round};
  }
  if (kind === 'boneFloor') {
    const rule = fight.groups.find(group => group.features?.boneFloor)?.features.boneFloor;
    if (!rule || actor.features?.boneFloor?.immuneToOwnFloor) throw new RangeError('No floor check is needed');
    const check = rollCheck(actor.abilities[rule.check.ability], {
      disadvantage:hasCondition(actor, 'poisoned') || hasCondition(actor, 'confused'), dice, random});
    check.success = check.total >= rule.check.dc;
    const result = structuredClone(actor);
    if (!check.success) result.movementLostThisTurn = combatNumber(result.movementLostThisTurn ?? 0) + rule.movementLoss;
    return {actor:result, event:{kind, check, movementLost:check.success ? 0 : rule.movementLoss}};
  }
  throw new RangeError('Unknown encounter hazard');
}

export function consumeLife(attacker, target, {distance, dice, random = Math.random} = {}) {
  const rule = attacker.features?.consumeLife;
  if (!attacker.hp || cannotAct(attacker) || !rule || target.hp !== 0 || !target.maxHp || target.dead) throw new RangeError('Consume Life is unavailable');
  if (combatNumber(distance) > rule.range) throw new RangeError('Target is out of range');
  const check = actorSave(target, rule.save.ability, rule.save.dc, {dice, magical:true, random});
  const source = structuredClone(attacker), victim = structuredClone(target);
  if (!check.success) { victim.dead = true; Object.assign(source, healDamage(source, rule.healing)); }
  if (source.features.invisibilityEndsOnAttack) source.conditions = source.conditions.filter(condition => condition.name !== 'invisible');
  return {attacker:source, target:victim, event:{kind:'consumeLife', check, killed:!check.success, healing:source.hp - attacker.hp}};
}
