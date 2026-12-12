import { initialDenLife } from './den-of-dragons.js';

export { initialDenLife as rollCastleLife };

const die = random => 1 + Math.floor(random() * 6);
const dice = random => die(random) + die(random);

export function castleDamage(roll, hit, bonus, armour) {
  if (roll < hit) return 0;
  return Math.max(0, Math.max(0, roll - 6) + bonus - armour);
}

export function createCastleFight(encounter, character, situation, random = Math.random) {
  const spec = structuredClone(encounter);
  const variant = spec.variants?.find(entry => entry.id === situation);
  if (spec.variants?.length && !variant) throw new RangeError('Choose an encounter situation');
  if (!Number.isSafeInteger(character.life) || character.life < 1 || character.life > character.maxLife) {
    throw new RangeError('Invalid current Life');
  }
  const player = structuredClone(character);
  const fight = {
    rulesVersion: 1,
    spec: { ...spec, ...variant?.rules },
    situation: variant?.id ?? null,
    player,
    foes: spec.enemies.map(enemy => ({
      ...enemy, maxLife: enemy.life, defeated: false, successfulHits: 0, streak: 0,
      boltsLeft: enemy.bolts?.count ?? 0,
    })),
    rounds: 0, status: 'fighting', first: null, playerLoss: 0, enemyLoss: 0,
    openingPending: !!spec.openingEnemyHit,
    arrows: spec.arrows?.count ?? 0,
    events: [],
  };
  if (spec.waveDuel) return fight;
  resolveCastleInitiative(fight, random);
  return fight;
}

export function resolveCastleInitiative(fight, random = Math.random) {
  if (fight.status !== 'fighting' || fight.first || fight.spec.waveDuel) return null;
  const spec = fight.spec;
  if (fight.player.slowed && !spec.dream) {
    fight.first = 'enemy';
  } else if (spec.first === 'player' || spec.first === 'enemy') {
    fight.first = spec.first;
  } else if (spec.first === 'sword') {
    fight.first = fight.player.swordDrawn ? 'player' : 'enemy';
  } else if (spec.initiativeTest) {
    const roll = spec.initiativeTest.dice === 1 ? die(random) : dice(random);
    fight.first = roll >= spec.initiativeTest.playerAt ? 'player' : 'enemy';
    fight.events.push({ kind: 'initiativeTest', roll, first: fight.first });
  } else {
    const roll = spec.initiativeDice === 1 ? die : dice;
    const player = roll(random);
    const enemy = roll(random);
    fight.first = player === enemy ? null : player > enemy ? 'player' : 'enemy';
    fight.events.push({ kind: 'initiative', player, enemy, first: fight.first });
  }
  return fight.first;
}

export function castleTargets(fight) {
  return fight.foes.map((foe, index) => ({ foe, index })).filter(({ foe }) => !foe.defeated);
}

function finish(fight, status) {
  fight.status = status;
  fight.events.push({ kind: 'result', status });
}

function hurtPlayer(fight, damage, lethal = false) {
  fight.playerLoss += damage;
  // The opening scrap stops at ten points lost. It cannot kill either fighter.
  if (fight.spec.lossLimit) {
    fight.player.life = Math.max(1, fight.player.life - damage);
    if (fight.playerLoss >= fight.spec.lossLimit) finish(fight, 'loss');
    return;
  }
  fight.player.life = lethal ? 0 : Math.max(0, fight.player.life - damage);
  if (fight.player.life <= 5) finish(fight, 'loss');
}

function hurtFoe(fight, foe, damage, naturalRoll = null) {
  if (fight.spec.lossLimit) {
    fight.enemyLoss += damage;
    foe.life = Math.max(1, foe.life - damage);
    foe.defeated = fight.enemyLoss >= fight.spec.lossLimit;
  } else if (foe.naturalKill) {
    foe.defeated = naturalRoll !== null && naturalRoll >= foe.naturalKill;
  } else {
    foe.life = Math.max(0, foe.life - damage);
    foe.defeated = foe.life <= 5;
  }
}

function enemyAttack(fight, foe, index, random, opening = false) {
  const spec = fight.spec;
  const magic = foe.boltsLeft > 0;
  const threshold = magic ? foe.bolts.hit : foe.hit;
  const roll = foe.automaticDamage ? null : dice(random);
  const hit = foe.automaticDamage || roll >= threshold;
  const armour = spec.playerArmour ?? (spec.dream || spec.ignorePlayerArmour ? 0 : fight.player.armour);
  const bonus = opening ? spec.openingEnemyHit.bonus : foe.bonus;
  const damage = magic ? (hit ? foe.bolts.damage : 0)
    : foe.automaticDamage ?? castleDamage(roll, threshold, bonus, armour);
  if (magic) foe.boltsLeft--;
  if (hit) foe.successfulHits++;
  foe.streak = hit ? foe.streak + 1 : 0;
  fight.events.push({ kind: opening ? 'opening' : magic ? 'enemyBolt' : 'enemy', index, roll, hit: !!hit, damage });
  if (opening && hit && spec.openingEnemyHit.laterDamage) {
    fight.events.push({ kind: 'laterDamage', damage: spec.openingEnemyHit.laterDamage });
  }
  let lethal = hit && (foe.lethalHit || (foe.lethalStreak && foe.streak >= foe.lethalStreak));
  if (hit && foe.venomEvery && foe.successfulHits % foe.venomEvery === 0) {
    const resistance = dice(random);
    lethal ||= resistance < foe.venomSave;
    fight.events.push({ kind: 'venom', roll: resistance, lethal: !!lethal });
  }
  hurtPlayer(fight, damage, lethal);
}

function playerAttack(fight, foe, index, random, attack) {
  const { player, spec } = fight;
  const roll = attack === 'bolt' ? null : dice(random);
  const hitAt = attack === 'arrow' ? spec.arrows.hit
    : attack === 'fireball' ? spec.magic.fireballHit
    : attack === 'nose' ? spec.noseHit
    : spec.playerHit ?? (spec.dream || spec.unarmed ? 7 : player.hit);
  const bonus = spec.playerBonus ?? (spec.dream || spec.unarmed ? 0 : player.bonus);
  let hit = attack === 'bolt' || roll >= hitAt;
  if (foe.naturalKill) hit = !['bolt', 'fireball', 'arrow'].includes(attack) && roll >= foe.naturalKill;
  let damage = 0;
  if (hit && !foe.naturalKill) {
    if (attack === 'arrow') damage = spec.arrows.damage;
    else if (attack === 'bolt') damage = spec.magic.boltDamage;
    else if (attack === 'fireball') damage = spec.magic.fireballDamage;
    else damage = castleDamage(roll, hitAt, bonus, foe.armour) * (attack === 'nose' ? spec.noseMultiplier : 1);
  }
  hurtFoe(fight, foe, damage, hit ? roll : null);
  fight.events.push({ kind: 'player', index, attack, roll, hit, damage, defeated: foe.defeated });
  if (!castleTargets(fight).length) finish(fight, 'win');
}

export function castleAttacks(fight) {
  if (fight.status !== 'fighting' || !fight.first || fight.spec.waveDuel) return [];
  if (fight.arrows > 0) return ['arrow'];
  const attacks = ['melee'];
  if (fight.spec.noseHit) attacks.push('nose');
  if (fight.spec.magic && !fight.spec.dream && !fight.spec.unarmed) {
    if (fight.player.boltsRight > 0) attacks.push('right');
    if (fight.player.boltsLeft > 0) attacks.push('left');
    if (fight.player.fireballs > 0) attacks.push('fireball');
  }
  return attacks;
}

export function rollCastleRound(fight, target, attack = 'melee', random = Math.random) {
  if (!castleAttacks(fight).includes(attack)) return null;
  const selected = castleTargets(fight).find(entry => entry.index === target);
  if (!selected) return null;
  const { spec, player } = fight;
  fight.events = [];
  if (fight.openingPending) {
    fight.openingPending = false;
    enemyAttack(fight, fight.foes[0], 0, random, true);
    if (fight.status !== 'fighting') return fight.events;
  }
  fight.rounds++;
  const ranged = attack === 'arrow';
  const enemyTurn = () => {
    for (const { foe, index } of castleTargets(fight)) {
      enemyAttack(fight, foe, index, random);
      if (fight.status !== 'fighting') break;
    }
  };
  if (!ranged && fight.first === 'enemy') enemyTurn();
  if (fight.status !== 'fighting') return fight.events;
  if (ranged) fight.arrows--;
  if (attack === 'right') player.boltsRight--;
  if (attack === 'left') player.boltsLeft--;
  if (attack === 'fireball') player.fireballs--;
  const isMelee = attack === 'melee' || attack === 'nose';
  const count = isMelee ? (fight.rounds === 1 && spec.openingEach ? fight.foes.length : spec.playerAttacks ?? 1) : 1;
  const targets = [selected, ...castleTargets(fight).filter(entry => entry.index !== target)].slice(0, count);
  for (const { foe, index } of targets) {
    playerAttack(fight, foe, index, random, ['right', 'left'].includes(attack) ? 'bolt' : attack);
    if (fight.status !== 'fighting') break;
  }
  if (!ranged && fight.first === 'player' && fight.status === 'fighting') enemyTurn();
  return fight.events;
}

export function rollCastleWaves(fight, random = Math.random) {
  if (!fight.spec.waveDuel || fight.status !== 'fighting') return null;
  const enemy = die(random);
  const player = die(random);
  fight.events = [{ kind: 'waves', enemy, player }];
  if (player === enemy) finish(fight, 'tie');
  else {
    if (enemy > player) fight.player.life /= 2;
    else if (fight.foes[0].life !== null) fight.foes[0].life /= 2;
    finish(fight, player > enemy ? 'win' : 'loss');
  }
  return fight.events;
}
