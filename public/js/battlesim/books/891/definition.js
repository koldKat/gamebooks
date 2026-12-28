import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({id: 891, title: 'Кибернетични войни', family: 'cybernetic-wars', stateKey: 'sim891', i18nPrefix: 'battlesim891'});
export { RULES_REVISION, CHANCE_TABLE, MANOEUVRES } from '../../engines/cybernetic-wars/rules.js';

export let EASY_PRESETS = [], HARD_PRESETS = [];
export const loadRoster = createRosterLoader(891, 'CATALOG', entries => {
  EASY_PRESETS = entries.filter(entry => entry.mode === 'easy').map(entry => entry.profile);
  HARD_PRESETS = entries.filter(entry => entry.mode === 'hard').map(entry => entry.profile);
});
