const difficulties = ['easy', 'normal', 'hard'];
const categories = ['brawling', 'armed', 'firearm'];

function integer(value, minimum, maximum) {
  if (value === '' || value == null || !Number.isInteger(Number(value))
      || Number(value) < minimum || Number(value) > maximum) {
    throw new RangeError('Enter a valid combat value');
  }
  return Number(value);
}

function difficulty(value = 'normal') {
  if (!difficulties.includes(value)) throw new RangeError('Invalid target difficulty');
  return value;
}

export function validateWeaponTable(weapons) {
  if (!Array.isArray(weapons) || weapons.length === 0
      || new Set(weapons.map(weapon => weapon.id)).size !== weapons.length) {
    throw new RangeError('Invalid weapon table');
  }
  for (const {id, label, category, hit, damage} of weapons) {
    if (!id || !label || !categories.includes(category)
        || hit?.length !== difficulties.length || damage?.length !== difficulties.length) {
      throw new RangeError('Invalid weapon profile');
    }
    hit.forEach(value => integer(value, 1, 10));
    damage.forEach(value => integer(value, 1, 100));
  }
  return weapons;
}

export function startFight(weapons, setup, encounter = {}) {
  validateWeaponTable(weapons);
  const weaponIds = new Set(weapons.map(weapon => weapon.id));
  const weapon = id => {
    if (!weaponIds.has(id)) throw new RangeError('Choose a weapon');
    return id;
  };
  const hero = {
    name: 'Fantom',
    skill: integer(setup.skill, 0, 100),
    hp: integer(setup.hp, 1, 300),
    weapon: weapon(setup.weapon),
    target: difficulty(encounter.playerTarget ?? setup.target),
    skills: categories.filter(category => !encounter.disableBonuses && setup.skills?.includes(category)),
  };
  if (encounter.playerWeapons?.length && !encounter.playerWeapons.includes(hero.weapon)) {
    throw new RangeError('Choose a weapon from the encounter');
  }
  const rows = setup.opponents ?? encounter.opponents;
  if (!Array.isArray(rows) || !rows.length || rows.length > 12) throw new RangeError('Choose opponents');
  const opponents = rows.map((row, index) => {
    const hp = integer(row.hp, 1, 300);
    const attacks = row.attacks ?? [row.weapon];
    if (!attacks.length || attacks.length > 4) throw new RangeError('Invalid number of opponent attacks');
    return {
      id: index, name: String(row.name || 'Opponent').trim().slice(0, 200),
      skill: integer(row.skill, 0, 100), hp,
      stopAt: row.stopAt == null ? 0 : integer(row.stopAt, 0, hp - 1),
      attacks: attacks.map(weapon),
      target: difficulty(row.target),
      damageMultiplier: integer(row.damageMultiplier ?? 1, 1, 4),
    };
  });
  const initialDamage = encounter.damageWithoutAthletics && !setup.athletics
    ? encounter.damageWithoutAthletics : encounter.initialDamage;
  hero.hp = Math.max(0, hero.hp - integer(initialDamage ?? 0, 0, 300));
  const game = {
    version: 1, section: encounter.section ?? null, weapons: structuredClone(weapons), hero, opponents,
    waveSize: integer(encounter.waveSize ?? opponents.length, 1, opponents.length),
    initiative: encounter.initiative === 'athletics' ? (setup.athletics ? 'hero' : 'opponents') : encounter.initiative,
    extraAttack: encounter.playerAttacks === 2 && (!encounter.optionalSecondAttack || setup.extraAttack !== false),
    lockTarget: encounter.lockTarget === true,
    playerMultiplier: integer(encounter.playerMultiplier ?? 1, 1, 4),
    additiveSkill: encounter.additiveSkill === true,
    openingOnly: encounter.openingOnly === true,
    opponentTarget: null, round: 0, wave: 0, queue: [], log: [],
    status: hero.hp ? 'fighting' : 'loss',
  };
  const opening = encounter.opening;
  if (initialDamage) game.log.push({kind: 'initialDamage', amount: initialDamage, remaining: hero.hp});
  if (game.status !== 'fighting') return game;
  if (opening?.side === 'opponents') {
    const count = integer(opening.count ?? 1, 1, 4);
    game.queue = Array.from({length: count}, () => ({
      side: 'opponents', attacker: 0, weapon: opponents[0].attacks[0], opening: true, targetDifficulty: opening.target,
    }));
  } else if (opening?.side === 'hero') {
    const enoughSkill = !opening.requireSkillAboveTotal || hero.skill > opponents.reduce((sum, row) => sum + row.skill, 0);
    if (enoughSkill) {
      const targets = opening.each ? opponents.map(row => row.id) : Array(integer(opening.count ?? 1, 1, 4)).fill(null);
      game.queue = targets.map(target => ({
        side: 'hero', target, opening: true, weapon: weapon(opening.weapon ?? hero.weapon),
        targetDifficulty: opening.target, multiplier: opening.multiplier,
      }));
    }
  }
  if (!game.queue.length) nextRound(game);
  return game;
}

function activeOpponents(game) {
  return game.opponents.slice(game.wave, game.wave + game.waveSize).filter(row => row.hp > row.stopAt);
}

function enemyAttacks(opponents, limit) {
  return opponents.flatMap(row => row.attacks.slice(0, limit).map(weapon => ({
    side: 'opponents', attacker: row.id, weapon,
  })));
}

function nextRound(game) {
  while (!activeOpponents(game).length && game.wave < game.opponents.length) game.wave += game.waveSize;
  const opponents = activeOpponents(game);
  const heroFirst = game.initiative === 'hero' || (game.initiative !== 'opponents'
    && game.hero.skill >= Math.max(...opponents.map(row => row.skill)));
  const heroTurns = Array.from({length: game.extraAttack ? 2 : 1}, () => ({side: 'hero', weapon: game.hero.weapon}));
  const enemyTurns = enemyAttacks(opponents);
  game.queue = heroFirst ? [...heroTurns, ...enemyTurns] : [...enemyTurns, ...heroTurns];
  game.opponentTarget = null;
  game.round++;
}

export function nextAttack(game) {
  if (game.status !== 'fighting') return null;
  const turn = game.queue[0];
  if (turn.side === 'opponents') return {...turn, targets: []};
  const opponents = activeOpponents(game);
  const target = turn.target ?? game.opponentTarget;
  const targets = (target == null ? opponents : opponents.filter(row => row.id === target)).map(row => row.id);
  return {...turn, targets};
}

export function resolveAttack(previous, roll, target) {
  const turn = nextAttack(previous);
  if (!turn) throw new RangeError('The fight has ended');
  const result = integer(roll, 1, 10);
  const game = structuredClone(previous);
  const playerTurn = turn.side === 'hero';
  const targetId = playerTurn ? integer(target ?? turn.targets[0], 0, game.opponents.length - 1) : null;
  if (playerTurn && !turn.targets.includes(targetId)) throw new RangeError('Choose a current opponent');
  const attacker = playerTurn ? game.hero : game.opponents[turn.attacker];
  const defender = playerTurn ? game.opponents[targetId] : game.hero;
  const profile = game.weapons.find(row => row.id === turn.weapon);
  const defendedWith = game.weapons.find(row => row.id === game.hero.weapon).category;
  const trainedDefense = !playerTurn && defendedWith !== 'firearm' && game.hero.skills.includes(defendedWith);
  const rating = difficulties.indexOf(difficulty(turn.targetDifficulty ?? (trainedDefense ? 'hard' : defender.target)));
  const trainedAttack = playerTurn && game.hero.skills.includes(profile.category);
  const baseMultiplier = turn.multiplier ?? game.playerMultiplier;
  const playerMultiplier = trainedAttack ? (game.additiveSkill ? baseMultiplier + 1 : baseMultiplier * 2) : baseMultiplier;
  const multiplier = playerTurn ? playerMultiplier : attacker.damageMultiplier;
  const hit = result <= profile.hit[rating];
  const damage = hit ? profile.damage[rating] * multiplier : 0;
  defender.hp = Math.max(0, defender.hp - damage);
  game.log.push({side: turn.side, weapon: profile.label, attacker: attacker.name, defender: defender.name,
    roll: result, hit, damage, remaining: defender.hp, round: game.round, opening: !!turn.opening});
  game.queue.shift();

  if (!game.hero.hp) game.status = 'loss';
  else if (game.opponents.every(row => row.hp <= row.stopAt)) game.status = 'win';
  else if (game.openingOnly && !game.queue.length) game.status = 'unresolved';
  if (game.status !== 'fighting') return game;

  if (playerTurn && !turn.opening && game.lockTarget && game.queue[0]?.side === 'hero') {
    if (defender.hp > defender.stopAt) game.opponentTarget = targetId;
    else game.queue.shift();
  } else {
    game.opponentTarget = null;
  }
  game.queue = game.queue.filter(action => {
    const opponent = game.opponents[action.attacker ?? action.target];
    return !opponent || opponent.hp > opponent.stopAt;
  });
  if (!activeOpponents(game).length || !game.queue.length) nextRound(game);
  return game;
}
