export let CRYPTS_ROSTER = Object.freeze([]);
export let CRYPTS_VARIANTS = Object.freeze({});
export let CRYPTS_EQUIPMENT = Object.freeze({});
export let CRYPTS_SPECIAL_ENEMIES = Object.freeze({});
export const CRYPTS_RULES = {};

export function createCryptsRoster(rows) {
  const rules = rows.find(row => row.support)?.support.rules;
  if (!rules) throw new Error('Missing Crypts encounter settings');
  // Both editions use the same mechanical rules and stable enemy names.
  Object.assign(CRYPTS_RULES, rules);
  return {
    roster: Object.freeze(rows.filter(row => row.kind === 'fixed').map(row => Object.freeze(row.enemy))),
    variants: Object.freeze(Object.fromEntries(rows.filter(row => row.variantEquipment).map(row => [row.key, row.variantEquipment]))),
    equipment: Object.freeze(Object.fromEntries(rows.filter(row => row.equipment).map(row => [row.key, row.equipment]))),
    special: Object.freeze(Object.fromEntries(rows.filter(row => row.kind !== 'fixed').map(row => [row.key, row]))),
    names: new Map(rows.map(({ key, enemy }) => [key, enemy.displayName ?? enemy.name])),
  };
}

export function cryptsEnemy(name, overrides = {}, roster = CRYPTS_ROSTER) {
  const enemy = roster.find(entry => entry.name === name);
  if (!enemy) throw new Error('Unknown Crypts of Terror enemy');
  return { ...enemy, maxLife: enemy.lifePoints, maxPower: enemy.power, ...overrides };
}

export function installCryptsRoster(rows) {
  const catalog = createCryptsRoster(rows);
  ({ roster: CRYPTS_ROSTER, variants: CRYPTS_VARIANTS, equipment: CRYPTS_EQUIPMENT, special: CRYPTS_SPECIAL_ENEMIES } = catalog);
  return catalog;
}

