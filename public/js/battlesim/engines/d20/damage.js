// Apply typed encounter damage without changing story, inventory, or campaign state.
import {combatNumber} from './dice.js';

export const DAMAGE_TYPES = Object.freeze(['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning',
  'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder', 'untyped']);
const physical = new Set(['bludgeoning', 'piercing', 'slashing']);

export function validateDefenses(defenses = {}) {
  if (!defenses || typeof defenses !== 'object' || Array.isArray(defenses)) throw new RangeError('Invalid defenses');
  const result = {};
  for (const key of ['immunities', 'resistances', 'vulnerabilities']) {
    const values = defenses[key] ?? [];
    if (!Array.isArray(values) || values.some(type => !DAMAGE_TYPES.includes(type))) throw new RangeError('Invalid damage type');
    result[key] = [...new Set(values)];
  }
  for (const key of ['nonmagicalPhysicalResistance', 'nonmagicalAttackResistance', 'silverBypassesPhysicalResistance',
    'nonmagicalNonsilveredWeaponImmunity']) {
    if (defenses[key] !== undefined && typeof defenses[key] !== 'boolean') throw new RangeError('Invalid resistance');
    result[key] = defenses[key] ?? false;
  }
  if (defenses.rangedPiercingResistance !== undefined) {
    if (typeof defenses.rangedPiercingResistance !== 'boolean') throw new RangeError('Invalid resistance');
    result.rangedPiercingResistance = defenses.rangedPiercingResistance;
  }
  if (defenses.nonmagicalTypeResistance != null) {
    if (!Array.isArray(defenses.nonmagicalTypeResistance)
        || defenses.nonmagicalTypeResistance.some(type => !DAMAGE_TYPES.includes(type))) throw new RangeError('Invalid resistance');
    result.nonmagicalTypeResistance = [...new Set(defenses.nonmagicalTypeResistance)];
  }
  return result;
}

export function mitigateDamage(amount, type, defenses = {}, {magical = false, silvered = false, attack = true, ranged = false} = {}) {
  combatNumber(amount);
  if (!DAMAGE_TYPES.includes(type) || typeof magical !== 'boolean' || typeof silvered !== 'boolean'
      || typeof attack !== 'boolean' || typeof ranged !== 'boolean') throw new RangeError('Invalid damage');
  const traits = validateDefenses(defenses);
  if (traits.immunities.includes(type) || traits.nonmagicalNonsilveredWeaponImmunity
      && attack && physical.has(type) && !magical && !silvered) {
    return {amount:0, immune:true, resisted:false, vulnerable:false};
  }
  const resisted = traits.resistances.includes(type) || attack && ranged && type === 'piercing' && traits.rangedPiercingResistance
    || attack && !magical && (traits.nonmagicalAttackResistance || traits.nonmagicalTypeResistance?.includes(type)
    || traits.nonmagicalPhysicalResistance && physical.has(type) && !(silvered && traits.silverBypassesPhysicalResistance));
  const vulnerable = traits.vulnerabilities.includes(type);
  // Multiple applicable resistances never stack; round the halved damage down.
  return {amount:(resisted ? Math.floor(amount / 2) : amount) * (vulnerable ? 2 : 1),
    immune:false, resisted:Boolean(resisted), vulnerable};
}

export function activeDefenses(actor) {
  const pool = actor.features?.layOnHands?.pool;
  if (pool == null || (actor.layOnHandsRemaining ?? pool) === 0) return actor.defenses;
  return {...actor.defenses,resistances:[...actor.defenses.resistances,'necrotic']};
}

export function validateVitality(actor) {
  if (!actor || typeof actor !== 'object') throw new RangeError('Invalid combatant');
  combatNumber(actor.maxHp);
  combatNumber(actor.hp, 0, actor.maxHp);
  combatNumber(actor.baseMaxHp ?? actor.maxHp, Math.max(1, actor.maxHp));
  if (actor.temporaryHp != null) combatNumber(actor.temporaryHp);
  return actor;
}

export function isDefeated(actor) {
  return actor.withdrawn === true ||
    actor.hp === 0 && (actor.dead || !actor.maxHp || (actor.zeroRecoveryTurn == null && !actor.features?.regeneration?.canRecoverFromZero));
}

export function applyDamage(actor, amount) {
  validateVitality(actor); combatNumber(amount);
  const absorbed = Math.min(amount, actor.temporaryHp ?? 0);
  const result = {...actor, hp:Math.max(0, actor.hp - amount + absorbed)};
  if (absorbed) result.temporaryHp -= absorbed;
  return result;
}

export function healDamage(actor, amount) {
  validateVitality(actor); combatNumber(amount);
  const result = {...actor};
  if (!actor.conditions?.some(condition => condition.blocksHealing)) result.hp = Math.min(actor.maxHp, actor.hp + amount);
  if (result.hp > 0) delete result.zeroRecoveryTurn;
  return result;
}

export function reduceMaximumHp(actor, amount) {
  validateVitality(actor); combatNumber(amount);
  const maxHp = Math.max(0, actor.maxHp - amount);
  return {...actor, baseMaxHp:actor.baseMaxHp ?? actor.maxHp, maxHp, hp:Math.min(actor.hp, maxHp)};
}
