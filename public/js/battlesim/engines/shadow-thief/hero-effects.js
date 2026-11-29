const pair = roll => [roll(6), roll(6)];
const total = dice => dice[0] + dice[1];

function hurt(actor, damage) {
  actor.endurance = Math.max(0, actor.endurance - damage);
}

export function resolveHeroOpening(player, enemies, rules, roll) {
  const notes = [];
  const enemy = enemies[0];
  if (rules.weakenWithCommunion) {
    enemy.skill = Math.max(0, enemy.skill - 2);
    hurt(enemy, 6);
    notes.push({kind:'ringWeakening', name:enemy.name});
  }
  if (rules.enemyFallDie) {
    const face = roll(rules.enemyFallDie);
    const damage = Math.max(0, face + (rules.enemyFallOffset || 0));
    hurt(enemy, damage);
    notes.push({kind:'enemyFall', name:enemy.name, dice:[face], damage});
  }
  if (rules.openingEnemyDamage) hurt(enemy, rules.openingEnemyDamage);
  if (rules.fallFreeHit && enemy.mount?.endurance > 0) {
    const dice = pair(roll);
    const passed = total(dice) <= player.skill;
    if (passed) hurt(enemy.mount, 4);
    notes.push({kind:'fallFreeHitRoll', dice, passed, damage:passed ? 4 : 0});
  }
  if (rules.ambushAgility != null) {
    const dice = pair(roll);
    const passed = total(dice) - (rules.ambushBonus || 0) <= rules.ambushAgility;
    if (passed) hurt(enemy, 2);
    notes.push({kind:'agilityAmbush', dice, passed, damage:passed ? 2 : 0});
  }
  if (rules.huntersSpear && enemy.endurance > 0) {
    const dice = pair(roll);
    const passed = total(dice) <= player.skill;
    const damage = passed ? roll(6) + 2 : 0;
    hurt(enemy, damage);
    notes.push({kind:'huntersSpearRoll', dice, passed, damage});
  }
  if (rules.archery && rules.arrows > 0) {
    const count = Math.min(rules.arrows, rules.archeryDie === 4 ? roll(4) : Math.floor(roll(6) / 2));
    for (let index = 0; index < count && enemy.endurance > 0 && enemy.mount.endurance > 0; index++) {
      const dice = pair(roll);
      const defense = pair(roll);
      const passed = total(dice) + player.skill > total(defense) + enemy.skill;
      const hitRider = passed && roll(6) <= (rules.archery === 'elrad' ? 3 : 2);
      const damage = passed ? 2 : 0;
      if (passed) hurt(hitRider ? enemy : enemy.mount, damage);
      notes.push({kind:passed ? hitRider ? 'arrowRider' : 'arrowMount' : 'arrowMiss', dice, defense, damage});
    }
    if (!count) notes.push({kind:'noOpeningShots'});
  }
  if (rules.mode === 'ebony-arrow') {
    const target = enemies[1];
    const dice = pair(roll);
    const defense = pair(roll);
    const passed = total(dice) + player.skill > total(defense) + target.skill;
    notes.push({kind:'ebonyArrow', dice, defense, passed});
    if (passed) {
      hurt(target, target.endurance);
      return {rules:{...rules, mode:'paired-one', enemyAttackRolls:2}, notes};
    }
    return {rules:{...rules, mode:'hero-paired'}, notes};
  }
  return {rules, notes};
}

export function offenceSkill(rules) {
  return (rules.skill || 0) + (rules.fightingPotion || 0) + (rules.devilsbane && rules.evil ? 2 : 0);
}

export function heroDamage(rules, damage) {
  return rules.devilsbane && rules.supernatural ? damage * 2 : damage;
}

export function applyStrategy(fight, roll) {
  const {rules, opponents} = fight;
  const fighter = rules.strategy && fight[rules.vostedeRole];
  if (!fighter) return null;
  const opponent = opponents.reduce((highest, enemy) => enemy.skill > highest ? enemy.skill : highest, 0);
  if (opponent <= fighter.skill) return null;
  const dice = pair(roll);
  const passed = total(dice) <= fighter.fortune;
  if (rules.strategy === 'match-cost') fighter.fortune = Math.max(0, fighter.fortune - 1);
  if (passed) fighter.skill = rules.strategy === 'one' ? fighter.skill + 1 : opponent;
  return {kind:'strategyRoll', name:fighter.name, dice, passed};
}

export function outgoingDamage(fight, key, damage, roll) {
  const base = key === 'player' ? heroDamage(fight.rules, damage) : damage;
  if (fight.roundHeroicHit !== key || fight.heroicHitUsed) return base;
  const dice = pair(roll);
  const passed = total(dice) <= fight[key].fortune;
  fight.heroicHitUsed = true;
  fight.roundNote = {kind:'heroicHitRoll', name:fight[key].name, dice, passed, damage:passed ? base : 0};
  return passed ? base * 2 : base;
}

export function shieldDamage(fight, damage, roll) {
  if (!fight.rules.sagnorShield || !fight.rules.supernatural || fight.shieldBlocks >= 3) return damage;
  if (total(pair(roll)) > fight.player.fortune) return 1;
  fight.shieldBlocks++;
  return 0;
}
