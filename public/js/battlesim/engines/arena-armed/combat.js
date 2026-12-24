// Fugitive, episodes 56–98 and 106–156. This engine only resolves an Arena bout.
const ATTACKS = {
  chop: { attribute: 'strength', codes: [2, 4, 6] },
  cut: { attribute: 'speed', codes: [3, 5, 6] },
  thrust: { attribute: 'agility', codes: [1, 5, 6] },
};

const RESERVES = {
  direct: { direct: 1, cautious: -1, waiting: 3 },
  cautious: { direct: 0, cautious: 1, waiting: 5 },
  defence: { direct: -3, cautious: 3, waiting: 0 },
};

function sum(fighter, ...attributes) {
  return attributes.reduce((total, key) => total + fighter[key], fighter.mastery);
}

function comparison(weapon, opposingWeapon, rating) {
  return weapon[rating] > opposingWeapon[rating] ? weapon[rating] : 0;
}

export function arenaOpeningTactic(prestige, playerMastery, opponentMastery) {
  if (prestige === 15) return null;
  if (prestige < 15) return 'direct';
  return opponentMastery > playerMastery ? 'cautious' : 'waiting';
}

export function arenaOpponentTactic(aggression) {
  if (aggression >= 5) return 'waiting';
  return aggression > 3 ? 'cautious' : 'direct';
}

function scoreOpponent(opponent, tactic, incomingReserve, playerAttacks) {
  const { weapon } = opponent;
  switch (tactic) {
    case 'direct':
      return {
        attack: sum(opponent, 'strength', 'strength') + weapon.damage - incomingReserve,
        defence: sum(opponent, 'agility') + weapon.durability,
      };
    case 'cautious':
      return {
        attack: sum(opponent, 'strength', 'speed') + weapon.damage - incomingReserve,
        defence: sum(opponent, 'strength', 'speed') + weapon.durability,
      };
    case 'waiting':
      return {
        attack: playerAttacks ? opponent.mastery + weapon.damage : 0,
        defence: sum(opponent, 'agility', 'speed') + weapon.durability - incomingReserve,
      };
    default:
      throw new RangeError('Choose an opponent tactic');
  }
}

function scoreDefence(player, opponentWeapon, tactic, defence) {
  const { weapon } = player;
  if (tactic === 'direct') return sum(player, 'agility');
  switch (defence) {
    case 'block':
      return sum(player, 'strength', 'strength')
        + (weapon.durability > opponentWeapon.damage ? weapon.durability : 0);
    case 'counter':
      return sum(player, 'strength', 'speed') + weapon.durability;
    case 'deflect':
      return sum(player, 'strength', 'agility') + (tactic === 'defence'
        ? weapon.durability + comparison(weapon, opponentWeapon, 'length') : 0);
    default:
      throw new RangeError('Choose a defence');
  }
}

function scoreAttack(player, opponentWeapon, tactic, strike, opponentAttacks) {
  const { weapon } = player;
  if (tactic === 'defence') return opponentAttacks ? player.mastery + weapon.damage : 0;
  const attack = ATTACKS[strike];
  if (!attack) throw new RangeError('Choose a strike');
  return sum(player, 'strength', attack.attribute)
    + (attack.codes.includes(weapon.code) ? weapon.damage : 0)
    + comparison(weapon, opponentWeapon, tactic === 'direct' ? 'weight' : 'length');
}

function classify(difference, aggression, reserve, feint = false) {
  if (!feint && difference < -5) return { code: 'heavyLoss', aggression: 1, reserve: -5 };
  if (difference < 0) return { code: 'slightLoss', aggression: aggression - 2, reserve: -3 };
  if (difference === 0) return { code: 'draw', aggression: 3, reserve: 0 };
  if (feint || difference < 5) return { code: 'slightAdvantage', aggression: aggression + 2, reserve: 5 };
  if (difference > 6) return { code: 'clearAdvantage', aggression: 5, reserve: 8 };
  // Section 97 does not assign a combat code to an advantage of exactly 5 or 6.
  return { code: null, aggression, reserve };
}

export function resolveArmedExchange({ player, opponent, tactic, opponentTactic, strike, defence, reserve, aggression }) {
  const playerAttacks = tactic === 'direct' || tactic === 'cautious';
  const opponentAttacks = opponentTactic !== 'waiting';
  const opposing = scoreOpponent(opponent, opponentTactic, reserve, playerAttacks);
  if (tactic === 'feint') {
    const feint = sum(player, 'agility', 'speed');
    const modifier = opponentTactic === 'direct' ? 3 : opponentTactic === 'cautious' ? 1
      : feint >= opposing.defence ? 5 : -5;
    return {
      attack: null, defence: null, opponentAttack: opposing.attack, opponentDefence: opposing.defence,
      playerLoss: 0, opponentLoss: 0, feintScore: feint + modifier,
      ...classify(feint + modifier - opposing.attack, aggression, modifier, true),
    };
  }
  const modifier = RESERVES[tactic]?.[opponentTactic];
  if (modifier === undefined) throw new RangeError('Choose a player tactic');
  const attack = scoreAttack(player, opponent.weapon, tactic, strike, opponentAttacks) + modifier;
  const guard = scoreDefence(player, opponent.weapon, tactic, defence);
  const playerLoss = Math.max(0, opposing.attack - guard);
  const opponentLoss = Math.max(0, attack - opposing.defence);
  return {
    attack, defence: guard, opponentAttack: opposing.attack, opponentDefence: opposing.defence,
    playerLoss, opponentLoss, feintScore: null,
    ...classify(opponentLoss - playerLoss, aggression, modifier),
  };
}

export function arenaBoutOutcome(playerLost, opponentLost, playerEndurance, opponentEndurance, limit) {
  // The reader explicitly gives the player's defeat precedence in a death bout.
  if (limit === 'death') {
    if (playerEndurance <= 0) return 'loss';
    return opponentEndurance <= 0 ? 'win' : null;
  }
  if (limit !== 10 && limit !== 11) throw new RangeError('Choose the First Blood rule for this bout');
  const playerFinished = playerLost >= limit;
  const opponentFinished = opponentLost >= limit;
  if (playerFinished && opponentFinished) return 'unresolved';
  if (playerFinished) return 'loss';
  return opponentFinished ? 'win' : null;
}
