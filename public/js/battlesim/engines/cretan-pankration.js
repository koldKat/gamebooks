export const PANKRATION_AREAS = Object.freeze(['head', 'groin', 'body']);

export function resolvePankrationStrike(fight, rules, area, roll) {
  const rolled = rules.rolls[roll - 1];
  if (!PANKRATION_AREAS.includes(area) || !rolled ||
      fight.heroEndurance <= 0 || fight.enemyEndurance <= 0) return null;

  const heroAttacking = fight.heroAttacking;
  const attack = heroAttacking ? area : rolled.attack;
  const block = heroAttacking ? rolled.defend : area;
  const blocked = attack === block;
  const damage = blocked ? 0 : rules.damage[attack];
  const heroEndurance = fight.heroEndurance - (heroAttacking ? 0 : damage);
  const enemyEndurance = fight.enemyEndurance - (heroAttacking ? damage : 0);

  return {
    blocked, damage, attack, block,
    fight: {
      heroEndurance,
      enemyEndurance,
      heroAttacking: blocked ? !heroAttacking : heroAttacking,
    },
    outcome: heroEndurance <= 0 ? 'loss' : enemyEndurance <= 0 ? 'win' : null,
    section: enemyEndurance === 0 ? rules.knockout : enemyEndurance < 0 ? rules.death : null,
  };
}
