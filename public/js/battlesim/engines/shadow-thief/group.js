import {offenceSkill, outgoingDamage, shieldDamage} from './hero-effects.js';

const alive = actor => (actor?.endurance ?? 0) > 0;

function hit(fighter, opponent, playerRoll, enemyRoll, result, damage) {
  return {fighter, opponent, playerRoll, enemyRoll, result, damage};
}

function takeDamage(actor, damage) {
  actor.endurance = Math.max(0, actor.endurance - damage);
}

function rollCombatants(fight, attack, roll) {
  const heroes = ['player', 'ally'].filter(key => alive(fight[key])).map(key => ({
    key, actor: fight[key],
    score: attack(fight[key].skill + (key === 'player' ? offenceSkill(fight.rules) : 0), undefined, roll),
  }));
  const foes = fight.opponents.flatMap((actor, index) => {
    if (!alive(actor)) return [];
    const opening = fight.round <= (actor.openingRounds ?? fight.rules.enemyOpeningRounds ?? 0)
      ? actor.openingSkill ?? fight.rules.enemyOpeningSkill ?? 0 : 0;
    return [{index, actor, score: attack(actor.skill + opening, actor.attackRolls ?? fight.rules.enemyAttackRolls, roll)}];
  });
  return {heroes, foes};
}

function highestWins(fight, hero, foes, roll) {
  const sorted = [...foes].sort((a, b) => b.score.total - a.score.total);
  const highest = sorted[0];
  const lowest = sorted.at(-1);
  const result = Math.sign(hero.score.total - highest.score.total);
  const foe = result > 0 ? lowest : highest;
  const baseDamage = result > 0 ? 2 : result < 0 && sorted[1]?.score.total !== highest.score.total
    ? foe.actor.damage ?? fight.rules.enemyFixedDamage ?? 2 : 0;
  const damage = modifiedDamage(fight, hero, result, baseDamage, roll);
  if (damage) takeDamage(result > 0 ? foe.actor : hero.actor, damage);
  return [hit(hero.key, foe.index, hero.score, foe.score, result, damage)];
}

function modifiedDamage(fight, hero, result, damage, roll) {
  if (!damage) return 0;
  if (result > 0) return outgoingDamage(fight, hero.key, damage, roll);
  if (hero.key !== 'player') return damage;
  if (fight.elemental?.effect === 'soul-drain' && roll(6) % 2) damage++;
  return shieldDamage(fight, damage, roll);
}

function opposed(fight, hero, foe, roll) {
  const result = Math.sign(hero.score.total - foe.score.total);
  const damage = modifiedDamage(fight, hero, result,
    result > 0 ? 2 : result < 0 ? foe.actor.damage ?? 2 : 0, roll);
  if (damage) takeDamage(result > 0 ? foe.actor : hero.actor, damage);
  return hit(hero.key, foe.index, hero.score, foe.score, result, damage);
}

function heroesAgainstOne(fight, heroes, foe, roll) {
  const mode = fight.rules.mode;
  const exchange = hero => opposed(fight, hero, foe, roll);
  if (mode === 'paired-one') {
    const ordered = [...heroes].sort((a, b) => b.score.total - a.score.total);
    const highest = ordered[0];
    if (highest.score.total >= foe.score.total) return [exchange(highest)];
    return [exchange(ordered.at(-1))];
  }
  const winners = heroes.filter(hero => hero.score.total > foe.score.total);
  if (mode === 'one-boss' && winners.length) return winners.map(exchange);
  if (mode === 'minion-party' && winners.length) {
    return [exchange([...winners].sort((a, b) => b.score.total - a.score.total)[0])];
  }
  if (mode === 'hero-paired' && winners.length) {
    return heroes.map(exchange);
  }
  const tied = heroes.find(hero => hero.score.total === foe.score.total);
  if (tied) return [exchange(tied)];
  const lowest = [...heroes].sort((a, b) => a.score.total - b.score.total)[0];
  return [exchange(lowest)];
}

export function resolveGroupRound(fight, attack, roll) {
  const {heroes, foes} = rollCombatants(fight, attack, roll);
  if (!heroes.length || !foes.length) return [];
  const mode = fight.rules.mode;
  if (mode === 'hero-paired' && heroes.length === 2 && foes.length === 2) {
    const assigned = fight.assignedGuard;
    return [opposed(fight, heroes[0], foes[assigned], roll), opposed(fight, heroes[1], foes[1 - assigned], roll)];
  }
  if (heroes.length === 2) return heroesAgainstOne(fight, heroes, foes[0], roll);
  if (mode !== 'hero-paired' || foes.length === 1) return highestWins(fight, heroes[0], foes, roll);

  // A lone fighter can wound one enemy and parry the other winning exchange.
  const hero = heroes[0];
  const weakest = [...foes].sort((a, b) => a.score.total - b.score.total)[0];
  return foes.map(foe => {
    if (foe !== weakest && hero.score.total > foe.score.total) {
      return hit(hero.key, foe.index, hero.score, foe.score, 1, 0);
    }
    return opposed(fight, hero, foe, roll);
  });
}

export function checkReinforcements(fight, roll) {
  const {rules, opponents} = fight;
  if (fight.round !== rules.reinforcementAfter + 1 || !rules.reinforcements) return null;
  const dice = [roll(6), roll(6)];
  const entry = rules.reinforcements[dice[0] + dice[1]];
  const alreadyFought = entry && (entry.section === rules.section ||
    rules.guardsAlreadyFought?.some(section => String(section) === String(entry.section)));
  if (!entry || alreadyFought) return {kind: 'noReinforcement', dice};
  opponents.push({...entry});
  return {kind: 'reinforcement', dice, name: entry.name};
}
