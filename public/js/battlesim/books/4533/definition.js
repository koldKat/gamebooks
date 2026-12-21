import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 4533,
  title: 'In the Labyrinth of Time',
  family: 'standalone',
  stateKey: 'sim4533',
  i18nPrefix: 'battlesim4533',
  language: 'en',
});

export let DREAM_ENCOUNTERS = {};
export const loadRoster = createRosterLoader(definition.id, 'DREAM_ENCOUNTERS', entries => {
  DREAM_ENCOUNTERS = Object.fromEntries(entries.flatMap(entry => entry.encounters)
    .map(encounter => [encounter.dream, encounter]));
});
