import { closeCombatSkill, resolveBowShot, resolveCloseAttack } from './combat.js';

const other = side => side === 'player' ? 'opponent' : 'player';
const sides = ['player', 'opponent'];
const live = fighter => fighter.endurance > 0;
const restricted = (fighter, kind, round) => (fighter.effects?.[kind] ?? 0) >= round;
const cannotAttack = (fighter, round) => restricted(fighter, 'attack', round) || restricted(fighter, 'retreat', round);
const canShoot = (fighter, round) => fighter.weapon === 'bow' && fighter.loaded
  && fighter.arrows > 0 && !restricted(fighter, 'bow', round);

function strikeOrder(rules, opponentRules, fight, plan) {
  const [player, opponent] = sides.map(side => ({ ...fight[side], ...plan[side] }));
  if (plan.phase === 'close') {
    if (player.ambushed !== opponent.ambushed) {
      const first = player.ambushed ? 'opponent' : 'player';
      return { order: [first, other(first)], simultaneous: false };
    }
    if (plan.entry !== 'both') return { order: [plan.entry, other(plan.entry)], simultaneous: false };
  }
  const skill = (fighter, book) => plan.phase === 'bow'
    ? fighter.skill
    : closeCombatSkill(book, fighter);
  const first = plan.phase === 'bow' && player.hidden !== opponent.hidden
    ? (player.hidden ? 'player' : 'opponent')
    : null;
  const difference = skill(player, rules) - skill(opponent, opponentRules);
  return {
    order: first ? [first, other(first)] : difference >= 0 ? sides : [...sides].reverse(),
    simultaneous: !first && difference === 0,
  };
}

function applyHit(fighter, result, critical, round) {
  fighter.endurance = Math.max(0, fighter.endurance - (result.damage ?? critical?.damage ?? 0));
  if (!critical) return;
  if (critical.fatal) fighter.endurance = 0;
  if (critical.drop) {
    if (critical.destroy && fighter.weapon !== 'unarmed') fighter.destroyed.push(fighter.weapon);
    fighter.weapon = 'unarmed';
    fighter.loaded = false;
  }
  if (critical.skill) {
    const lost = Math.min(fighter.skill, critical.skill);
    fighter.skill -= lost;
    if (critical.skillRounds) {
      fighter.recovery.push({ amount: lost, round: round + critical.skillRounds });
    }
  }
  for (const [kind, duration] of Object.entries(critical.limits ?? {})) {
    const expires = duration === 'fight' ? Number.MAX_SAFE_INTEGER : round + duration;
    fighter.effects[kind] = Math.max(fighter.effects[kind] ?? 0, expires);
  }
}

export function newDuel(player, opponent) {
  const fighter = input => ({ ...input, loaded: false, effects: {}, recovery: [], destroyed: [] });
  return { player: fighter(player), opponent: fighter(opponent), round: 1, closeStarted: false,
    result: null, captured: false, log: [] };
}

export function resolveExchange(rules, previous, plan, opponentRules = rules) {
  if (previous.result) throw new RangeError('duel_finished');
  if (!['bow', 'close'].includes(plan.phase) || !['both', ...sides].includes(plan.entry)) {
    throw new RangeError('invalid');
  }
  const fight = structuredClone(previous);
  const { round } = fight;
  const attackers = sides.filter(side => plan[side].attack);
  if (plan.phase === 'close' && sides.includes(plan.capture) && fight.closeStarted) {
    throw new RangeError('capture_first');
  }
  for (const side of sides) {
    if (plan[side].load && (plan.phase !== 'bow' || fight[side].weapon !== 'bow' || fight[side].loaded
        || restricted(fight[side], 'bow', round) || cannotAttack(fight[side], round) || !fight[side].arrows)) {
      throw new RangeError('cannot_load');
    }
    if (plan[side].attack && cannotAttack(fight[side], round)) throw new RangeError('cannot_attack');
    if (plan.phase === 'bow' && plan[side].attack && !canShoot(fight[side], round)) throw new RangeError('cannot_shoot');
  }
  const { order, simultaneous } = strikeOrder(rules, opponentRules, fight, plan);
  const first = order.find(side => attackers.includes(side));
  if (plan.phase === 'close' && sides.includes(plan.capture)
      && (plan.capture !== first || !plan[other(first)].ambushed)) {
    throw new RangeError('capture_first');
  }
  const origin = structuredClone(fight);

  for (const side of order) {
    const victim = other(side);
    const actor = (simultaneous ? origin : fight)[side];
    const input = plan[side];
    const target = fight[victim];
    if (!input.attack || !live(actor) || !live((simultaneous ? origin : fight)[victim])
        || cannotAttack(actor, round) || (plan.phase === 'bow' && !canShoot(actor, round))) continue;
    const criticalCallouts = input.critical1 && input.critical2 ? [input.critical1, input.critical2] : null;
    const capture = plan.phase === 'close' && plan.capture === side;
    // Both players use their own attack grid and look up wounds in their own book.
    const attackerRules = side === 'player' ? rules : opponentRules;
    const defenderRules = victim === 'player' ? rules : opponentRules;
    const criticalRows = defenderRules.criticalHitRows[plan.phase];
    const result = plan.phase === 'bow' ? resolveBowShot(attackerRules, {
      shooterCall: input.call, opponentCall: input.answer, criticalCallouts, combatSkill: actor.skill,
      range: input.range, obstruction: input.obstruction || plan[victim].hidden,
      stayedStill: input.stayedStill, unaware: input.unaware, arrows: actor.arrows,
      loaded: actor.loaded && actor.weapon === 'bow', blocked: restricted(actor, 'bow', round),
      criticalRows,
    }) : resolveCloseAttack(attackerRules, {
      attackerCall: input.call, defenderCall: input.answer, criticalCallouts,
      firstAction: !fight.closeStarted && side === first, simultaneous, capture, ambush: plan[victim].ambushed,
      criticalRows,
    });
    if (result.type === 'unavailable') throw new RangeError('cannot_shoot');
    if (result.type === 'critical' && !result.number) throw new RangeError('critical_callouts');
    const critical = result.number ? defenderRules.criticalHitEffects[plan.phase][result.number - 2] : null;
    const canCapture = capture && !fight.closeStarted && side === first && !critical?.fatal;
    applyHit(target, result, critical, round);
    if (canCapture && !live(target)) fight.captured = true;
    if (plan.phase === 'bow') {
      fight[side].arrows = result.arrows;
      fight[side].loaded = result.loaded;
    }
    fight.log.push({ round, side, type: result.type, damage: result.damage ?? critical?.damage ?? 0,
      injury: result.injury, effect: result.effect });
  }

  if (plan.phase === 'bow') fight.closeStarted = false;
  else if (attackers.length) fight.closeStarted = true;
  for (const side of sides) {
    const fighter = fight[side];
    if (plan[side].load && live(fighter) && !cannotAttack(fighter, round)
        && fighter.weapon === 'bow' && !restricted(fighter, 'bow', round)) {
      fighter.loaded = true;
      fight.log.push({ round, side, type: 'loaded' });
    }
    if (fighter.pendingWeapon && !restricted(fighter, 'change', round)) {
      fighter.weapon = fighter.pendingWeapon;
      fighter.pendingWeapon = null;
    }
    for (const recovery of fighter.recovery.filter(e => e.round === round)) fighter.skill += recovery.amount;
    fighter.recovery = fighter.recovery.filter(e => e.round > round);
  }
  fight.result = !live(fight.player)
    ? (live(fight.opponent) ? 'loss' : 'draw')
    : (!live(fight.opponent) ? 'win' : null);
  fight.log = fight.log.slice(-100);
  fight.round++;
  return fight;
}

export function selectWeapon(fight, side, weapon) {
  if (fight.result || restricted(fight[side], 'change', fight.round)) throw new RangeError('cannot_change');
  if (fight[side].destroyed.includes(weapon)) throw new RangeError('weapon_destroyed');
  fight[side].pendingWeapon = weapon;
  fight[side].weapon = 'unarmed';
  fight[side].loaded = false;
}
