function callout(number) {
  if (!Number.isInteger(number) || number < 1 || number > 10) {
    throw new RangeError('Callouts must be whole numbers from 1 to 10');
  }
  return number;
}

function hit(cell, multiplier, chart, criticalCallouts) {
  if (cell === '*') {
    if (!criticalCallouts) return { type: 'critical' };
    const number = callout(criticalCallouts[0]) + callout(criticalCallouts[1]);
    const [injury, effect] = chart[number - 2];
    return { type: 'critical', number, injury, effect };
  }
  if (!Number.isInteger(cell) || cell < 0) throw new RangeError('Missing combat grid cell');
  return cell === 0 ? { type: 'miss' } : { type: 'hit', damage: cell * multiplier };
}

export function closeCombatSkill(rules, { skill, weapon, endurance, startingEndurance, unaware, ambushed }) {
  const modifiers = rules.closeSkillAdjustment;
  const quartersLost = startingEndurance > 0
    ? Math.max(0, Math.floor(4 * (startingEndurance - endurance) / startingEndurance))
    : 0;
  return skill + (modifiers[weapon] ?? 0)
    + (unaware ? modifiers.unaware : 0)
    + (ambushed ? modifiers.ambushed : 0)
    + quartersLost * modifiers.perQuarterOfEnduranceLost;
}

export function resolveCloseAttack(rules, {
  attackerCall, defenderCall, criticalCallouts, firstAction, simultaneous, ambush, capture,
  criticalRows = rules.criticalHitRows.close,
}) {
  if (capture && !ambush) throw new RangeError('Capture requires a successful close combat ambush');
  const cell = rules.closeGrid[callout(attackerCall) - 1][callout(defenderCall) - 1];
  const multiplier = firstAction && capture ? 3 : firstAction && !simultaneous ? 2 : 1;
  return hit(cell, multiplier, criticalRows, criticalCallouts);
}

export function resolveBowShot(rules, {
  shooterCall, opponentCall, criticalCallouts, combatSkill, range,
  obstruction, stayedStill, unaware, arrows, loaded, inCloseCombat, blocked,
  criticalRows = rules.criticalHitRows.bow,
}) {
  if (!loaded || arrows < 1 || inCloseCombat || blocked) return { type: 'unavailable' };
  if (![1, 2, 3].includes(range)) throw new RangeError('Bow range must be 1, 2, or 3');
  const modifiers = rules.bowColumnAdjustment;
  const originalColumn = Math.max(0, rules.fireSkillBands.findLastIndex(minimum => combatSkill >= minimum));
  const shift = (range === 2 ? modifiers.rangeTwo : range === 3 ? modifiers.rangeThree : 0)
    + (obstruction ? modifiers.obstruction : 0)
    + (stayedStill ? modifiers.stayedStill : 0)
    + (unaware ? modifiers.unaware : 0);
  const column = Math.max(0, Math.min(rules.fireSkillBands.length - 1, originalColumn + shift));
  const number = callout(shooterCall) + callout(opponentCall);
  const result = hit(rules.bowGrid[number - 2][column], 1, criticalRows, criticalCallouts);
  return { ...result, arrows: arrows - 1, loaded: false };
}
