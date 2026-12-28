import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({id: 4839, title: 'Cybernetic Wars', family: 'cybernetic-wars', stateKey: 'sim4839', i18nPrefix: 'battlesim4839'});
export { RULES_REVISION, CHANCE_TABLE, MANOEUVRES } from '../../engines/cybernetic-wars/rules.js';

export let EASY_PRESETS = [], HARD_PRESETS = [];
export const loadRoster = createRosterLoader(4839, 'CATALOG', entries => {
  EASY_PRESETS = entries.filter(entry => entry.mode === 'easy').map(entry => entry.profile);
  HARD_PRESETS = entries.filter(entry => entry.mode === 'hard').map(entry => entry.profile);
});
