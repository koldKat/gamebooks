// Resolve encounter conditions, printed drains, and damage-triggered defenses.
import {combatNumber, damageExpression, rollDamage, rollSave} from './dice.js';
import {applyDamage, reduceMaximumHp, DAMAGE_TYPES} from './damage.js';

const abilities = new Set(['str', 'dex', 'con', 'int', 'wis', 'cha']);
const conditions = new Set(['blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled',
  'incapacitated', 'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained',
  'stunned', 'unconscious', 'confused', 'blurred', 'quicksand', 'shielded', 'burning', 'displaced', 'hindered', 'cursed', 'demoralized',
  'focusedRecovery', 'diseased', 'blessed', 'barkskin', 'charging', 'frozenLimb']);
const disabling = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'];
const automaticFailure = ['paralyzed', 'petrified', 'stunned', 'unconscious'];

export const hasCondition = (actor, condition) => actor.conditions?.some(item => item.name === condition) ?? false;
export const cannotAct = actor => disabling.some(key => hasCondition(actor, key));

export function armorClass(actor) {
  const conditions = actor.conditions ?? [];
  const total = actor.ac + conditions.reduce((sum, condition) => sum + (condition.acBonus ?? 0), 0);
  const floor = Math.max(total, ...conditions.map(condition => condition.acFloor ?? 0));
  return Math.min(floor, ...conditions.map(condition => condition.acCap ?? Infinity));
}

export function blessingBonus(actor, random, value) {
  return hasCondition(actor,'blessed') ? value == null ? rollDamage('1d4',{random}).amount : combatNumber(value,1,4) : 0;
}

export function validateCondition(source) {
  if (!source || !conditions.has(source.name)) throw new RangeError('Invalid combat condition');
  const value = structuredClone(source);
  if (value.remainingTurns != null) combatNumber(value.remainingTurns, 1, 10000);
  if (value.save) {
    if (!abilities.has(value.save.ability)) throw new RangeError('Invalid condition save');
    combatNumber(value.save.dc, 0, 1000);
  }
  if (value.repeatSave && !value.save) throw new RangeError('Missing repeated save');
  if (value.repeatSave != null && ![true, false, 'start'].includes(value.repeatSave)) throw new RangeError('Invalid repeated save timing');
  if (value.concentrationMinimum != null) combatNumber(value.concentrationMinimum, 0, 1000);
  if (value.acBonus != null) combatNumber(value.acBonus, -100, 100);
  if (value.acCap != null) combatNumber(value.acCap, 0, 1000);
  if (value.acFloor != null) combatNumber(value.acFloor, 0, 1000);
  if (value.expiresAtStart != null && typeof value.expiresAtStart !== 'boolean') throw new RangeError('Invalid condition timing');
  for (const key of ['endsOnDamage','endsIfIncapacitated','blocksHealing','attackDisadvantage','immuneAfterSave']) {
    if (value[key] != null && typeof value[key] !== 'boolean') throw new RangeError('Invalid condition rule');
  }
  if (value.startTurnDamage) {
    damageExpression(value.startTurnDamage.formula);
    if (!DAMAGE_TYPES.includes(value.startTurnDamage.type)) throw new RangeError('Invalid ongoing damage type');
  }
  return value;
}

export function validateHitEffects(effects = []) {
  if (!Array.isArray(effects) || effects.length > 10) throw new RangeError('Invalid attack effects');
  return effects.map(effect => {
    if (!['condition', 'maximumHpDrain', 'strengthDrain', 'nextAttackDisadvantage'].includes(effect?.kind)) throw new RangeError('Invalid attack effect');
    if (effect.save) {
      if (!abilities.has(effect.save.ability)) throw new RangeError('Invalid effect save');
      combatNumber(effect.save.dc, 0, 1000);
    }
    if (effect.kind === 'condition') validateCondition(effect.condition);
    if (effect.kind === 'strengthDrain') damageExpression(effect.formula);
    if (effect.skipTags != null && (!Array.isArray(effect.skipTags)
        || effect.skipTags.some(tag => typeof tag !== 'string' || !tag || tag.length > 60))) throw new RangeError('Invalid condition exception');
    return structuredClone(effect);
  });
}

// Standard condition mechanics follow the 2014 SRD; a book-specific confused
// condition also affects saves, as specified by its own effect description.
export function attackConditions(attacker, target, {distance, ignoreInvisibility = false, ignoreBlur = false} = {}) {
  if (cannotAct(attacker)) throw new RangeError('Combatant cannot act');
  const nearMatters = hasCondition(target, 'prone') || hasCondition(target, 'paralyzed') || hasCondition(target, 'unconscious');
  if (nearMatters) combatNumber(distance);
  const near = distance != null && distance <= 5;
  return {
    advantage:!ignoreInvisibility && hasCondition(attacker, 'invisible')
      || ['paralyzed', 'petrified', 'stunned', 'unconscious', 'restrained', 'quicksand', 'blinded'].some(key => hasCondition(target, key))
      || hasCondition(target, 'prone') && near,
    disadvantage:attacker.conditions?.some(item => item.attackDisadvantage)
      || ['blinded', 'poisoned', 'prone', 'restrained', 'confused', 'quicksand', 'hindered'].some(key => hasCondition(attacker, key))
      || !ignoreInvisibility && hasCondition(target, 'invisible') || !ignoreBlur && hasCondition(target, 'blurred')
      || hasCondition(target, 'prone') && !near
      || hasCondition(target, 'displaced') && !cannotAct(target) && target.currentSpeed !== 0,
    criticalOnHit:near && (hasCondition(target, 'paralyzed') || hasCondition(target, 'unconscious')),
  };
}

export function actorSave(actor, ability, dc, options = {}) {
  if (!abilities.has(ability)) throw new RangeError('Invalid saving throw');
  combatNumber(dc, 0, 1000);
  if (['str', 'dex'].includes(ability) && automaticFailure.some(key => hasCondition(actor, key))) {
    return {rolls:[], automaticFailure:true, success:false, bonus:actor.saves[ability], total:null};
  }
  return rollSave(actor.saves[ability]+blessingBonus(actor,options.random,options.blessDie), dc, {...options,
    advantage:Boolean(options.advantage || options.magical && actor.magicResistance
      || actor.features?.saveAdvantageAgainst?.includes(options.condition)),
    disadvantage:Boolean(options.disadvantage || hasCondition(actor, 'confused') || hasCondition(actor, 'hindered')
      || ability === 'dex' && hasCondition(actor, 'restrained'))});
}

export function addCondition(actor, source) {
  const condition = validateCondition(source);
  if (actor.conditionImmunities?.includes(condition.name)) return {actor, immune:true};
  if (condition.immuneAfterSave && hasCondition(actor, condition.name)) return {actor, immune:true};
  // Independently applied effects retain independent durations and saves.
  if ((actor.conditions?.length ?? 0) >= 30) throw new RangeError('Too many active conditions');
  const updated = {...actor, conditions:[...(actor.conditions ?? []), condition]};
  if (cannotAct(updated)) updated.conditions = updated.conditions.filter(c=>!c.endsIfIncapacitated && c.concentrationMinimum == null);
  return {actor:updated, immune:false};
}

export function resolveDamageFeatures(before, amount, {critical = false, radiant = false, damageTypes = [], dice = {}, random = Math.random} = {}) {
  combatNumber(amount);
  let actor = applyDamage(before, amount); const events = [];
  if (actor.temporaryHp !== before.temporaryHp) {
    events.push({kind:'temporaryHpAbsorbed', amount:before.temporaryHp-actor.temporaryHp, current:actor.temporaryHp});
  }
  const delayedRecovery = before.features?.zeroHpRecovery;
  if (amount > 0 && actor.hp === 0 && delayedRecovery && actor.maxHp && !actor.dead) {
    if (delayedRecovery.blockedBy.some(type => damageTypes.includes(type))) {
      delete actor.zeroRecoveryTurn;
      actor.dead = true;
      events.push({kind:'regenerationBlocked'});
    } else if (before.hp > 0) {
      actor.zeroRecoveryTurn = (actor.turn ?? 0)+1;
      events.push({kind:'zeroHpRecoveryPending'});
    }
  }
  if (amount > 0 && before.features?.regeneration?.blockedBy?.some(type => damageTypes.includes(type))) {
    actor.regenerationBlocked = true;
  }
  const fortitude = before.features?.undeadFortitude;
  if (before.hp > 0 && actor.hp === 0 && amount > 0 && fortitude && !critical && !radiant) {
    const dc = combatNumber(fortitude.dcBase, 0, 1000) + amount;
    const check = actorSave(actor, 'con', dc, {dice:dice.fortitude, random});
    if (check.success) actor.hp = 1;
    events.push({kind:'fortitude', dc, check});
  }
  if (amount > 0) {
    const retained = [];
    for (const [index, condition] of (actor.conditions ?? []).entries()) {
      if (condition.endsOnDamage) continue;
      if (condition.concentrationMinimum == null) { retained.push(condition); continue; }
      const dc = Math.max(condition.concentrationMinimum, Math.floor(amount / 2));
      const check = actorSave(actor, 'con', dc, {dice:dice.concentration?.[index], random});
      events.push({kind:'concentration', condition:condition.name, dc, check});
      if (check.success && actor.hp > 0) retained.push(condition);
    }
    actor.conditions = retained;
  }
  return {actor, events};
}

export function drainAbilityScore(actor, ability, amount) {
  const previous = combatNumber(actor.abilityScores?.[ability], 1, 1000);
  const current = Math.max(0, previous-amount);
  const difference = Math.floor(current/2)-Math.floor(previous/2);
  actor.abilityScores[ability] = current;
  actor.abilities[ability] += difference;
  actor.saves[ability] += difference;
  if (ability === 'dex' && actor.initiativeBonus != null) actor.initiativeBonus += difference;
  for (const attack of actor.attacks) {
    if (attack.ability === ability) attack.bonus += difference;
    for (const part of attack.damage) if (part.ability === ability) {
      const parsed = damageExpression(part.formula), modifier = parsed.modifier + difference;
      part.formula = parsed.count ? `${parsed.count}d${parsed.sides}${modifier < 0 ? '' : '+'}${modifier}` : String(Math.max(0, modifier));
      if (part.fixed != null) part.fixed = Math.max(0, part.fixed + difference);
    }
  }
  if (!current) { actor.hp = 0; actor.dead = true; }
  return current;
}

export function resolveHitEffects(target, attack, amount, {dice = [], damageSaves = [], initialSaveResolved = false, random = Math.random} = {}) {
  combatNumber(amount);
  let actor = structuredClone(target); const events = [];
  for (const [index, effect] of validateHitEffects(attack.effects).entries()) {
    if (effect.skipTags?.some(tag => actor.tags?.includes(tag))) {
      events.push({kind:effect.kind, exception:true}); continue;
    }
    const check = effect.damageSaveIndex != null ? damageSaves[effect.damageSaveIndex]
      : effect.save && !(effect.initialSaveAlreadyResolved && initialSaveResolved) ? actorSave(actor, effect.save.ability, effect.save.dc,
        {dice:dice[index]?.save, magical:effect.magical, condition:effect.condition?.name, random}) : null;
    if (check?.success) { events.push({kind:effect.kind, check, applied:false}); continue; }
    if (effect.kind === 'maximumHpDrain') {
      actor = reduceMaximumHp(actor, amount); events.push({kind:effect.kind, amount, check, applied:true});
    } else if (effect.kind === 'strengthDrain') {
      if (actor.abilityScores?.str == null) throw new RangeError('Enter current Strength');
      const roll = rollDamage(effect.formula, {dice:dice[index]?.damage, random});
      const current = drainAbilityScore(actor, 'str', roll.amount);
      events.push({kind:effect.kind, amount:roll.amount, current, roll, applied:true});
    } else if (effect.kind === 'nextAttackDisadvantage') {
      actor.nextAttackDisadvantage = true;
      events.push({kind:effect.kind, check, applied:true});
    } else {
      const condition = {...effect.condition, magical:Boolean(effect.magical || attack.magical)};
      if (effect.repeatSave) { condition.save = effect.save; condition.repeatSave = true; }
      const result = addCondition(actor, condition); actor = result.actor;
      events.push({kind:effect.kind, condition:condition.name, check, applied:!result.immune, immune:result.immune});
    }
  }
  return {actor, events};
}

export function endActorTurn(source, {dice = [], random = Math.random} = {}) {
  const actor = structuredClone(source), events = [], retained = [];
  for (const [index, original] of (actor.conditions ?? []).entries()) {
    const condition = validateCondition(original);
    const check = condition.repeatSave === true ? actorSave(actor, condition.save.ability, condition.save.dc,
      {dice:dice[index], magical:condition.magical, random}) : null;
    if (condition.remainingTurns != null) condition.remainingTurns--;
    const ended = Boolean(check?.success || condition.remainingTurns === 0);
    events.push({kind:'conditionTurn', condition:condition.name, check, ended,
      ...(condition.frozenBy && {frozenBy:condition.frozenBy})});
    if (!ended) retained.push(condition);
  }
  actor.conditions = retained;
  return {actor, events};
}
