import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({id: 4842, title: 'The Mountain of Death', family: 'mountain-of-death', stateKey: 'sim4842', i18nPrefix: 'battlesim4842'});
export { ABILITIES, DEFAULT_CHARACTER, RULES_REVISION } from '../../engines/mountain-of-death/rules.js';

export let ENCOUNTERS = [], OPPONENT_PRESETS = [];
export const MOUNTAIN_RULES = {};
export const loadRoster = createRosterLoader(4842, 'ENCOUNTERS', entries => {
  const rules = entries.find(entry => entry.support)?.support.rules;
  if (!rules) throw new Error('Incomplete Mountain of Death settings');
  Object.assign(MOUNTAIN_RULES, rules);
  ENCOUNTERS = entries.map(({support,...entry}) => entry);
  OPPONENT_PRESETS = entries.flatMap(entry => entry.enemies.map(enemy => ({...enemy, displayName: `${enemy.displayName} (${entry.id})`})));
});
