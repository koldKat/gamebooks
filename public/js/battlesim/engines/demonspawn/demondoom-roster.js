export let DEMONDOOM_ROSTER = Object.freeze([]);
export const DEMONDOOM_RULES = {};

export function createDemondoomRoster(rows) {
  const rules = rows.find(row => row.support)?.support.rules;
  if (!rules) throw new Error('Missing Demondoom encounter settings');
  Object.assign(DEMONDOOM_RULES, rules);
  return Object.freeze(rows.filter(row => row.kind === 'fixed').map(row => Object.freeze(row.enemy)));
}

export function installDemondoomRoster(rows) {
  DEMONDOOM_ROSTER = createDemondoomRoster(rows);
  return DEMONDOOM_ROSTER;
}

export function demondoomEnemy(name, overrides = {}, roster = DEMONDOOM_ROSTER) {
  const enemy = roster.find(entry => entry.name === name);
  if (!enemy) throw new Error('Unknown Demondoom enemy');
  return { ...enemy, maxLife: enemy.lifePoints, maxPower: enemy.power, ...overrides };
}
