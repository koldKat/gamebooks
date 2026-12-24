import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 4710,
  title: 'Arena 3',
  family: 'arena-three',
  stateKey: 'sim4710',
  i18nPrefix: 'battlesim4710',
});

export let ENCOUNTER_RULES = {};
export const loadRoster = createRosterLoader(definition.id, 'ENCOUNTER_RULES', entries => {
  ENCOUNTER_RULES = Object.fromEntries(entries.map(entry => [entry.enemyName, entry]));
});
