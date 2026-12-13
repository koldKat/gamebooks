import { shadowsThreshold } from '../../engines/forbidden-gateway.js';

const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const die = random => 1 + Math.floor(random() * 6);
const roll = (count, random) => Array.from({ length: count }, () => die(random));
const sum = dice => dice.reduce((value, face) => value + face, 0);

function conflictTarget(attacker, defender) {
  if (attacker < 2) return 0;
  if (defender < 2) return 12;
  return shadowsThreshold(Math.min(attacker, 12), Math.min(defender, 12));
}

function resolveCheck(check, actor, defender, random) {
  const score = check.value ?? actor[check.attribute];
  const target = check.opposed
    ? conflictTarget(score + (check.modifier ?? 0), defender[check.opposed])
    : score + (check.modifier ?? 0);
  const dice = roll(2, random);
  const doubleOne = dice.every(value => value === 1);
  const success = check.atLeast ? sum(dice) >= target
    : check.strict ? sum(dice) < target : sum(dice) <= target;
  return { dice, target, success, doubleOne };
}

function damageFor(rule, random, multiplier = 1) {
  if (!rule) return { amount: 0, dice: [] };
  const dice = roll(rule.dice ?? 0, random);
  return { amount: (sum(dice) + (rule.fixed ?? 0)) * multiplier, dice };
}

function defeated(enemy) {
  return enemy.stamina === 0 || enemy.endurance === 0;
}

function finish(fight, outcome, destination) {
  fight.status = outcome;
  fight.destination = destination ?? null;
}

function hurt(target, pool, damage) {
  if (target[pool] !== undefined) target[pool] = Math.max(0, target[pool] - damage);
}

function checkPlayerAlive(fight) {
  if (fight.player.stamina === 0 || fight.player.endurance === 0) {
    finish(fight, 'loss', fight.player.stamina === 0 ? fight.spec.loss : fight.spec.insanity);
    return false;
  }
  return true;
}

function enemyAttack(fight, profiles, events, random) {
  for (const [index, enemy] of fight.enemies.entries()) {
    if (defeated(enemy)) continue;
    for (const attack of profiles) {
      const result = resolveCheck(attack.check, enemy, fight.player, random);
      const event = { type: 'reply', index, ...result, damage: 0, pool: attack.damage?.pool };
      events.push(event);
      if (!result.success) continue;
      const { amount } = damageFor(attack.damage, random, result.doubleOne && !attack.noCritical ? 2 : 1);
      event.damage = amount;
      if (event.pool) hurt(fight.player, event.pool, amount);
      if (!checkPlayerAlive(fight)) return false;
      if (attack.followUp) {
        const second = resolveCheck(attack.followUp, enemy, fight.player, random);
        events.push({ type: 'reply', index, ...second, damage: 0 });
        const destination = second.success ? attack.followUpDestination : attack.destination;
        if (destination) {
          finish(fight, second.success ? attack.followUpOutcome ?? 'continue' : 'continue', destination);
          return false;
        }
      } else if (attack.destination) {
        finish(fight, attack.outcome ?? 'continue', attack.destination);
        return false;
      }
      if (attack.stopExchange) return false;
      break;
    }
  }
  return true;
}

export function beginTerrorsEncounter(spec, player, { bullets = 0, dust = 0, health } = {}, random = Math.random) {
  if (!spec?.actions?.length || !spec.enemies?.length
    || !integer(bullets, 0, 9) || !integer(dust, 0, 3)
    || !['strength', 'dexterity', 'mentality'].every(key => integer(player[key], 1, 12))
    || !['stamina', 'endurance'].every(key => integer(player[key], 1, player[key + 'Initial']))) return null;

  let initialHealthDice = [];
  const enemies = spec.enemies.map(enemy => ({ ...enemy }));
  const remainingLimit = spec.sharedHealthDice ? spec.sharedHealthDice * 6 : enemies.length === 1 ? enemies[0].stamina : 0;
  if (health !== undefined && !integer(health, 1, remainingLimit)) return null;
  if (health === undefined && spec.sharedHealthDice) {
    initialHealthDice = roll(spec.sharedHealthDice, random);
    health = sum(initialHealthDice);
  }
  if (health !== undefined) enemies[0].stamina = health;
  return {
    spec: structuredClone(spec), player: { ...player }, enemies, bullets, dust, initialHealthDice,
    shotsFired: 0, round: 0, status: 'fighting', destination: null,
  };
}

export function terrorsActiveTargets(fight) {
  return fight.enemies.map((enemy, index) => ({ enemy, index })).filter(({ enemy }) => !defeated(enemy));
}

export function terrorsActionCapacity(fight, id) {
  const action = fight.spec.actions.find(candidate => candidate.id === id);
  if (!action || fight.status !== 'fighting') return 0;
  if (action.resource === 'bullets') return Math.min(fight.bullets, action.volley);
  if (action.resource === 'dust') return Math.min(fight.dust, 1);
  if (action.onlyWithoutBullets && fight.bullets > 0) return 0;
  return 1;
}

// Resolve a combat exchange and return its events. A printed transition stops the
// simulator at that episode; it never opens or decides the next part of the story.
export function resolveTerrorsExchange(fight, actionId, targetIndex, count = 1, random = Math.random) {
  const capacity = terrorsActionCapacity(fight, actionId);
  const enemy = fight.enemies[targetIndex];
  if (!integer(count, 1, capacity) || !enemy || defeated(enemy)) return null;

  const action = fight.spec.actions.find(candidate => candidate.id === actionId);
  const events = [];
  const counter = action.counter ?? fight.spec.counter ?? [];
  const enemyFirst = action.enemyFirst ?? fight.spec.enemyFirst;
  fight.round++;
  if (enemyFirst && !enemyAttack(fight, counter, events, random)) return events;

  if (action.resource) fight[action.resource] -= count;
  if (action.resource === 'bullets') fight.shotsFired += count;

  const checks = [];
  for (let shot = 0; shot < count; shot++) {
    const result = action.automatic ? { dice: [], target: null, success: true }
      : resolveCheck(action.check, fight.player, enemy, random);
    const rule = result.success ? action.damage : action.missDamage;
    const critical = result.success && result.doubleOne && !action.noCritical;
    const { amount, dice } = damageFor(rule, random, (critical ? 2 : 1) * (action.damageMultiplier ?? 1));
    if (rule?.pool) hurt(enemy, rule.pool, amount);
    events.push({ type: 'attack', index: targetIndex, ...result, damage: amount, damageDice: dice, pool: rule?.pool });
    checks.push(result.success);
  }

  const branch = checks.some(Boolean) ? action.hit : action.miss;
  if (branch) finish(fight, branch.outcome ?? 'continue', branch.destination);
  if (fight.status !== 'fighting') return events;

  if (fight.enemies.every(defeated)) {
    finish(fight, 'win', action.win ?? fight.spec.win);
    return events;
  }

  if (!enemyFirst && !enemyAttack(fight, counter, events, random)) return events;
  if (action.repeat === false) finish(fight, 'continue', action.survive);
  return events;
}
