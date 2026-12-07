// Positive losses fall on the player's detachment, negative losses on its opponent.
const casualtyValues = new Set([-15, -10, -5, 5, 10, 15]);

export function validCasualtyTable(table) {
  return Array.isArray(table) && table.length === 6 && table.every(
    row => Array.isArray(row) && row.length === 3 && row.every(value => casualtyValues.has(value)),
  );
}

export function resolveSkirmishRound(allies, enemies, die, table) {
  if (![allies, enemies].every(value => Number.isSafeInteger(value) && value > 0) ||
      !Number.isInteger(die) || die < 1 || die > 6 || !validCasualtyTable(table)) return null;
  const column = allies > enemies ? 0 : allies === enemies ? 1 : 2;
  const casualties = table[die - 1][column];
  const next = {
    allies: Math.max(0, allies - Math.max(casualties, 0)),
    enemies: Math.max(0, enemies + Math.min(casualties, 0)),
  };
  return {
    ...next,
    alliedLosses: allies - next.allies,
    enemyLosses: enemies - next.enemies,
    outcome: next.allies === 0 ? 'loss' : next.enemies === 0 ? 'win' : null,
  };
}
