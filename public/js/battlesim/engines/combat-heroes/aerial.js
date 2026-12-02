// Resolve one exchange. Players still navigate the printed picture-views themselves.
const sides = ['player', 'opponent'];
const other = side => side === 'player' ? 'opponent' : 'player';
const separationPhases = new Set(['mid', 'end']);
const ranges = new Map([['close', 2], ['medium', 0], ['long', -2]]);
const areas = ['front', 'side', 'rear'];
const skillCeilings = [5, 10, 14, 17, 20, 23, 26, 29, 35, 39, Infinity];

export const aerialMoves = Object.freeze({
  A: { speed: 'boost', direction: 'left', action: 'turn' },
  B: { speed: 'boost', direction: 'straight', action: 'straight' },
  C: { speed: 'boost', direction: 'right', action: 'turn' },
  D: { speed: 'cruise', direction: 'left', action: 'turn' },
  E: { speed: 'cruise', direction: 'straight', action: 'straight' },
  F: { speed: 'cruise', direction: 'straight', action: 'halfLoop' },
  G: { speed: 'cruise', direction: 'right', action: 'turn' },
  H: { speed: 'glide', direction: 'left', action: 'turn' },
  I: { speed: 'glide', direction: 'left', action: 'bank' },
  J: { speed: 'glide', direction: 'straight', action: 'hover' },
  K: { speed: 'glide', direction: 'right', action: 'bank' },
  L: { speed: 'glide', direction: 'right', action: 'turn' },
});

export const aerialAttitudes = Object.freeze({
  front: ['front'], frontLeft: ['side', 'front'], frontRight: ['side', 'front'],
  left: ['side'], right: ['side'], rearLeft: ['side', 'rear'], rearRight: ['side', 'rear'], rear: ['rear'],
});

function callout(value, max) {
  if (!Number.isInteger(value) || value < 1 || value > max) throw new RangeError('aerial_callout');
  return value;
}

export function firingResult(rules, shooter, range, call, answer) {
  if (!ranges.has(range)) throw new RangeError('aerial_range');
  const number = callout(call, 10) + callout(answer, 10);
  const base = skillCeilings.findIndex(max => currentAerialSkill(shooter) <= max);
  const endurancePenalty = shooter.endurance < 10 ? 2 : shooter.endurance < 20 ? 1 : 0;
  const column = Math.max(0, Math.min(10, base + ranges.get(range) - endurancePenalty));
  return rules.firingGrid[number - 2][column];
}

export function currentAerialSkill(ship) {
  return Math.max(0, ship.skill - (ship.penalties ?? []).reduce((sum, p) => sum + p.skill, 0));
}

export function damageByAttitude(attitude, amount) {
  const hit = Object.hasOwn(aerialAttitudes, attitude) && aerialAttitudes[attitude];
  if (!hit) throw new RangeError('aerial_attitude');
  return hit.length === 1
    ? { [hit[0]]: amount }
    : { side: Math.ceil(amount / 2), [hit[1]]: Math.floor(amount / 2) };
}

function newShip(rules, setup) {
  const { skill, endurance, boxes = rules.boxes } = setup;
  if (!Number.isInteger(skill) || skill < 0 || !Number.isInteger(endurance) || endurance < 1
      || areas.some(area => !Number.isInteger(boxes[area]) || boxes[area] < 1 || boxes[area] > rules.boxes[area])) {
    throw new RangeError('aerial_setup');
  }
  return { skill, endurance, boxes: { ...boxes }, limits: {}, penalties: [], manoeuvre: null,
    wingFire: 0, hullDeadline: null };
}

export function startAerialDuel(rules, rivalRules, setup) {
  return { player: newShip(rules, setup.player), opponent: newShip(rivalRules, setup.opponent),
    round: 1, separated: false, result: null, reason: null, log: [] };
}

function active(ship, limit, round) {
  return Boolean(ship.limits[limit] && ship.limits[limit] >= round);
}

export function allowedAerialMove(ship, move, round) {
  if (!Object.hasOwn(aerialMoves, move)) return false;
  const { speed, direction, action } = aerialMoves[move];
  const previous = aerialMoves[ship.manoeuvre];
  return !(active(ship, speed, round)
    || (active(ship, 'boostOnly', round) && speed !== 'boost')
    || (active(ship, 'fixedSpeed', round) && previous && speed !== previous.speed)
    || (active(ship, 'fixedDirection', round) && previous && direction !== previous.direction)
    || (active(ship, 'turn', round) && action === 'turn')
    || (active(ship, 'halfLoop', round) && action === 'halfLoop')
    || (active(ship, 'bank', round) && action === 'bank')
    || (active(ship, 'boostTurn', round) && speed === 'boost' && action === 'turn'));
}

export function canAerialFire(ship, range, round) {
  return ranges.has(range) && !active(ship, 'firing', round)
    && (range === 'close' || !active(ship, 'closeOnly', round));
}

function afloat(ship) {
  return ship.endurance > 0 && areas.every(area => ship.boxes[area] > 0);
}

function applyDamage(target, damage) {
  for (const [area, points] of Object.entries(damage)) {
    const lost = Math.min(points, target.boxes[area]);
    target.boxes[area] -= lost;
    target.endurance = Math.max(0, target.endurance - lost * (area === 'front' ? 3 : area === 'side' ? 1 : 0));
  }
}

function applyCritical(target, critical, round) {
  if (critical.fatal) target.endurance = 0;
  if (critical.endurance) target.endurance = Math.max(0, target.endurance - critical.endurance);
  if (critical.rear) applyDamage(target, { rear: critical.rear });
  if (critical.skill) target.penalties.push({ skill: critical.skill, until: round + critical.skillRounds });
  for (const [limit, duration] of Object.entries(critical.limits ?? {})) {
    const expires = duration === 'fight' ? Number.MAX_SAFE_INTEGER : round + duration;
    target.limits[limit] = Math.max(expires, target.limits[limit] ?? 0);
  }
  if (critical.wingFire) target.wingFire = Math.max(target.wingFire, critical.wingFire);
  if (critical.hullFire) {
    target.hullDeadline = Math.min(target.hullDeadline ?? Infinity, round + critical.hullFire);
  }
}

function resolveShot(rules, ship, shot, shared, round) {
  if (!shot.fire) return null;
  // The picture-view must show the On Target indicator. The player supplies that fact.
  if (!shot.onTarget || !canAerialFire(ship, shot.range, round)) throw new RangeError('aerial_cannot_fire');
  const cell = firingResult(rules, ship, shot.range, shared.playerCall, shared.opponentCall);
  if (cell === 'M') return { type: 'miss' };
  if (cell === '★') {
    const sections = Object.hasOwn(aerialAttitudes, shot.attitude) && aerialAttitudes[shot.attitude];
    if (!sections) throw new RangeError('aerial_attitude');
    const area = sections.length === 1 ? sections[0] : shot.criticalArea;
    if (!sections.includes(area)) throw new RangeError('aerial_critical_area');
    const number = callout(shot.criticalCall, 5) + callout(shot.criticalAnswer, 5);
    return { type: 'critical', area, number, critical: rules.criticalCharts[area][number - 2] };
  }
  return { type: 'hit', damage: damageByAttitude(shot.attitude, cell) };
}

function combatOutcome(fight) {
  if (afloat(fight.player) && afloat(fight.opponent)) return;
  fight.result = afloat(fight.player) ? 'win' : afloat(fight.opponent) ? 'loss' : 'draw';
  fight.reason = 'destroyed';
  fight.separated = false;
}

function appendLogs(fight, logs) {
  fight.log = [...fight.log, ...logs].slice(-100);
}

export function resolveAerialRound(rules, rivalRules, previous, plan) {
  if (previous.result || previous.separated) throw new RangeError('aerial_not_ready');
  const { round } = previous;
  for (const side of sides) {
    if (!allowedAerialMove(previous[side], plan[side].move, round)) throw new RangeError('aerial_move');
  }
  // Look up both shots at the start of the exchange before applying either result.
  const shots = [
    resolveShot(rules, previous.player, plan.player, plan, round),
    resolveShot(rivalRules, previous.opponent, plan.opponent, plan, round),
  ];
  const fight = structuredClone(previous);
  const log = [];
  for (const side of sides) {
    const ship = fight[side];
    ship.manoeuvre = plan[side].move;
    ship.penalties = ship.penalties.filter(p => p.until > round);
    if (ship.wingFire) {
      if (aerialMoves[ship.manoeuvre].speed === 'boost') ship.wingFire--;
      else {
        ship.endurance = 0;
        log.push({ round, side, type: 'wing_fire' });
      }
    }
  }
  for (const [index, side] of sides.entries()) {
    const shot = shots[index];
    if (!shot) continue;
    const recipient = fight[other(side)];
    if (shot.type === 'hit') applyDamage(recipient, shot.damage);
    if (shot.type === 'critical') applyCritical(recipient, shot.critical, round);
    log.push({ round, side, type: shot.type, damage: shot.damage, area: shot.area,
      number: shot.number, name: shot.critical?.name, effect: shot.critical?.effect });
  }
  // The reader determines the views. The player reports whether both are out of sight.
  fight.separated = separationPhases.has(plan.separation);
  if (!fight.separated) expireHullFires(fight, round, log);
  combatOutcome(fight);
  if (fight.separated) log.push({ round, type: 'separated' });
  appendLogs(fight, log);
  fight.round++;
  return fight;
}

function expireHullFires(fight, round, log) {
  for (const side of sides) {
    const ship = fight[side];
    if (ship.hullDeadline !== null && ship.hullDeadline <= round) {
      ship.endurance = 0;
      log.push({ round, side, type: 'hull_fire' });
    }
  }
}

export function decideAerialSeparation(previous, { player, opponent }) {
  if (!previous.separated || previous.result || ![player, opponent].every(v => typeof v === 'boolean')) {
    throw new RangeError('aerial_not_separated');
  }
  const fight = structuredClone(previous);
  const round = fight.round - 1;
  fight.separated = false;
  const log = [];
  if (player || opponent) {
    fight.result = player === opponent ? 'draw' : player ? 'loss' : 'win';
    fight.reason = 'escape';
    log.push({ round, type: 'escape', player, opponent });
  } else {
    expireHullFires(fight, round, log);
    combatOutcome(fight);
    log.push({ round, type: 'restart' });
  }
  appendLogs(fight, log);
  return fight;
}
