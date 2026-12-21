import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({ id: 4563, title: 'The Phantom Wind', family: 'magic-of-darkness', language: 'en', stateKey: 'sim4563', i18nPrefix: 'battlesim4563' });
let encounters = [];
export const loadRoster = createRosterLoader(definition.id, 'ENCOUNTERS', entries => {
  encounters = Object.freeze(entries);
});
export const readEncounters = () => encounters;
