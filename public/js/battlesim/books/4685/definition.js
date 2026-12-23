import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({ id: 4685, title: 'The Vampires of Flavia: The Taste of Blood', family: 'taste-of-blood', stateKey: 'sim4685', i18nPrefix: 'battlesim4685', language: 'en' });
export let CREATURE_ATTRIBUTES = {};
export const loadRoster = createRosterLoader(4685, 'CREATURE_ATTRIBUTES', entries => {
  CREATURE_ATTRIBUTES = Object.fromEntries(entries.map(entry => [entry.name, entry.attributes]));
});
