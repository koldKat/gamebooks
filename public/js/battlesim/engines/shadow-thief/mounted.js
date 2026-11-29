import {offenceSkill} from './hero-effects.js';

function attack(skill, roll) {
  const dice = [roll(6), roll(6)];
  return {dice, total: skill + dice[0] + dice[1]};
}

const mounted = fighter => fighter.mount?.endurance > 0;
const reduce = (fighter, damage) => { fighter.endurance = Math.max(0, fighter.endurance - damage); };

function damageRider(fighter, riderDamage, mountDamage) {
  if (riderDamage) reduce(fighter, riderDamage);
  if (mountDamage) reduce(fighter.mount, mountDamage);
  return {riderDamage, mountDamage, damage: riderDamage + mountDamage};
}

function mountedDamage(loser, face) {
  if (face <= 2) return damageRider(loser, 0, 2);
  if (face <= 4) return damageRider(loser, 1, 1);
  return damageRider(loser, 2, face === 6 ? 2 : 0);
}

export function resolveMountedExchange(player, opponent, rules, roll) {
  const playerMounted = mounted(player);
  const opponentMounted = mounted(opponent);
  const playerSkill = player.skill + offenceSkill(rules);
  const exchange = {fighter: 'player', opponent: 0, result: 0, damage: 0};
  let result;
  let damage = {};

  if (playerMounted && opponentMounted) {
    exchange.playerRoll = attack(playerSkill + player.mount.aggression, roll);
    exchange.enemyRoll = attack(opponent.skill + opponent.mount.aggression, roll);
    result = Math.sign(exchange.playerRoll.total - exchange.enemyRoll.total);
    if (result) damage = mountedDamage(result > 0 ? opponent : player, roll(6));
  } else if (playerMounted) {
    exchange.playerRoll = attack(playerSkill + player.mount.aggression + player.mount.endurance, roll);
    exchange.enemyRoll = attack(opponent.skill + opponent.endurance, roll);
    result = Math.sign(exchange.playerRoll.total - exchange.enemyRoll.total);
    if (result > 0) damage = damageRider(opponent, 3, 0);
    if (result < 0) {
      const face = roll(6);
      damage = damageRider(player, face === 6 ? 2 : face >= 4 ? 1 : 0, face === 6 ? 0 : 2);
    }
    if (rules.mountDagger && opponent.endurance > 0 && player.mount.endurance > 0) {
      const strike = attack(opponent.skill, roll);
      const difference = strike.total - player.mount.aggression;
      const dagger = {
        fighter: 'player', opponent: 0, playerRoll: {total: player.mount.aggression},
        enemyRoll: strike, result: -Math.sign(difference), damage: Math.abs(difference),
        riderDamage: Math.max(0, -difference), mountDamage: Math.max(0, difference),
      };
      if (difference > 0) reduce(player.mount, difference);
      if (difference < 0) reduce(opponent, -difference);
      return [{...exchange, result, ...damage}, dagger];
    }
  } else if (opponentMounted) {
    exchange.playerRoll = attack(playerSkill + player.endurance + (rules.lanceBonus || 0), roll);
    exchange.enemyRoll = {dice: [], total: opponent.skill + opponent.mount.aggression + opponent.mount.endurance};
    result = exchange.playerRoll.total >= exchange.enemyRoll.total ? 1 : -1;
    if (result > 0) {
      const face = roll(6);
      damage = damageRider(opponent, face === 6 ? 2 : 0, face <= 3 ? 1 : face <= 5 ? 2 : 0);
    } else damage = damageRider(player, 3, 0);
  } else {
    return null;
  }
  return [{...exchange, result, ...damage}];
}
