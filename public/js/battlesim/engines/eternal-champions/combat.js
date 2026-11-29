const startingMoves = new Set(['powerStrike', 'monkeyHeart', 'revitalize']);

function integer(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError('Invalid combat value');
  }
  return value;
}

function normalizeOpponent(opponent) {
  const name = opponent.name?.trim();
  if (!name) throw new RangeError('Opponent name is required');
  const hp = integer(opponent.hp, 1);
  return {
    name, hp, maxHp: hp,
    power: integer(opponent.power, 0, 5),
    defence: integer(opponent.defence, 0, 5),
    retreatAt: integer(opponent.retreatAt ?? 0, 0, hp - 1),
    ...(opponent.damageAbsorption && {damageAbsorption: integer(opponent.damageAbsorption)}),
  };
}

function alive(fight) {
  return fight.opponents.flatMap((enemy, index) => enemy.hp > enemy.retreatAt ? [index] : []);
}

export function activeTargets(fight) {
  const targets = alive(fight);
  return fight.mode === 'sequential' ? targets.slice(0, 1) : targets;
}

export function startEternalFight(stats, encounter) {
  if (!startingMoves.has(stats.move)) throw new RangeError('Choose one starting move');
  if (!['player', 'enemy'].includes(encounter.initiative)) throw new RangeError('Invalid initiative');
  if (!['simultaneous', 'sequential'].includes(encounter.mode)) throw new RangeError('Invalid group mode');
  if (!encounter.opponents.length) throw new RangeError('At least one opponent is required');
  const assist = encounter.assist;
  if (assist && (encounter.opponents.length !== 1 || !assist.name?.trim())) {
    throw new RangeError('An assisted encounter requires one opponent and a named ally');
  }
  const maxHp = integer(stats.maxHp, 1);
  return {
    rulesVersion: 1,
    status: 'fighting',
    round: 1,
    initiative: encounter.initiative,
    turn: encounter.initiative,
    mode: encounter.mode,
    ...(assist && {assist: {name: assist.name, afterRounds: integer(assist.afterRounds, 1)}}),
    player: {
      hp: integer(stats.hp, 1, maxHp), maxHp,
      power: integer(stats.power, 0, 5),
      defence: integer(stats.defence, 0, 5),
      recovery: integer(stats.recovery, 0, 5),
      innerStrength: integer(stats.innerStrength),
      move: stats.move,
      eagleClaw: stats.eagleClaw === true,
      medkitUses: integer(stats.medkitUses ?? 0, 0, 2),
    },
    opponents: encounter.opponents.map(normalizeOpponent),
    events: [],
  };
}

function attack(fight, attacker, defender, roll, bonus, extraDamage, detail) {
  const die = integer(roll(), 1, 6);
  const hit = die + bonus > defender.defence;
  const damage = hit
    ? Math.min(defender.hp, Math.max(0, attacker.power + extraDamage - (defender.damageAbsorption ?? 0)))
    : 0;
  defender.hp -= damage;
  fight.events.push({kind: 'attack', round: fight.round, die, bonus, hit, damage, ...detail});
}

function nextRound(fight) {
  if (fight.assist?.afterRounds === fight.round) {
    const [opponent] = fight.opponents;
    opponent.hp = 0;
    fight.events.push({kind: 'assist', round: fight.round, name: fight.assist.name, target: opponent.name});
    fight.status = 'win';
    fight.turn = null;
    return;
  }
  fight.round++;
  fight.turn = fight.initiative;
}

function playerAttack(fight, action, roll) {
  if (fight.turn !== 'player' || !activeTargets(fight).includes(action.target)) {
    throw new RangeError('Invalid player attack');
  }
  const {player} = fight;
  const move = action.move === true;
  const eagleClaw = action.eagleClaw === true;
  if ((move && player.move === 'revitalize') || (eagleClaw && !player.eagleClaw)) {
    throw new RangeError('Attack move is unavailable');
  }
  const spent = Number(move) + Number(eagleClaw);
  if (spent > player.innerStrength) throw new RangeError('Insufficient Inner Strength');
  player.innerStrength -= spent;
  const bonus = move && player.move === 'monkeyHeart' ? 2 : 0;
  const extraDamage = (move && player.move === 'powerStrike' ? 2 : 0) + Number(eagleClaw);
  const opponent = fight.opponents[action.target];
  attack(fight, player, opponent, roll, bonus, extraDamage, {target: action.target, spent});
  if (!alive(fight).length) {
    fight.status = 'win';
    fight.turn = null;
  } else if (fight.initiative === 'enemy'
      || (fight.mode === 'sequential' && opponent.hp <= opponent.retreatAt)) {
    nextRound(fight);
  } else {
    fight.turn = 'enemy';
  }
}

function enemyAttack(fight, roll) {
  if (fight.turn !== 'enemy') throw new RangeError('It is not the opponents’ turn');
  const {player} = fight;
  for (const index of activeTargets(fight)) {
    attack(fight, fight.opponents[index], player, roll, 0, 0, {opponent: index});
    if (player.hp === 0) {
      fight.status = 'loss';
      fight.turn = null;
      return;
    }
  }
  if (fight.initiative === 'player') nextRound(fight);
  else fight.turn = 'player';
}

function recover(fight, kind) {
  const {player} = fight;
  if (player.hp === player.maxHp) throw new RangeError('Life Points are full');
  const medkit = kind === 'medkit';
  if (medkit) {
    if (!player.medkitUses) throw new RangeError('Medical kit is exhausted');
    player.medkitUses--;
  } else {
    if (player.move !== 'revitalize' || !player.innerStrength || !player.recovery) {
      throw new RangeError('Revitalize is unavailable');
    }
    player.innerStrength--;
  }
  const amount = Math.min(player.maxHp - player.hp, medkit ? 3 : player.recovery);
  player.hp += amount;
  fight.events.push({kind, round: fight.round, amount});
}

export function advanceEternalFight(previous, action, roll = () => 1 + Math.floor(Math.random() * 6)) {
  if (previous.rulesVersion !== 1 || previous.status !== 'fighting') {
    throw new RangeError('No active battle');
  }
  const fight = {
    ...previous,
    player: {...previous.player},
    opponents: previous.opponents.map(enemy => ({...enemy})),
    events: [...previous.events],
  };
  switch (action.kind) {
    case 'attack': playerAttack(fight, action, roll); break;
    case 'enemy': enemyAttack(fight, roll); break;
    case 'revitalize':
    case 'medkit': recover(fight, action.kind); break;
    default: throw new RangeError('Invalid combat action');
  }
  if (fight.events.length > 200) fight.events = fight.events.slice(-200);
  return fight;
}
