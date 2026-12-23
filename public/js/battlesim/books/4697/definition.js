import { createRosterLoader } from '../../roster-data.js';
import { normalizeDuelActor } from '../../engines/shangri-duel/core.js';
export const definition = Object.freeze({id: 4697, title: 'The Avenger of Shangri', family: 'shangri-duel', stateKey: 'sim4697', i18nPrefix: 'battlesim4697', language: 'en'});
export let OPPONENTS = [];
export const loadRoster = createRosterLoader(4697, 'OPPONENTS', entries => {
  OPPONENTS = entries.map(row => normalizeDuelActor(row));
});
