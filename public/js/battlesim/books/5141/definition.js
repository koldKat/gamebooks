import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 5141,
  title: 'Kaloyan and the Golden Seal',
  language: 'en',
  family: 'kaloyan',
  stateKey: 'sim5141',
  i18nPrefix: 'battlesim5141',
});

export let encounters = [];
export const loadRoster = createRosterLoader(definition.id, 'ENCOUNTERS', entries => {
  encounters = Object.freeze(entries);
});
