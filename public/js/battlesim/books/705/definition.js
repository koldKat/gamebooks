import { createRosterLoader } from '../../roster-data.js';
import { normalizeDuelActor } from '../../engines/shangri-duel/core.js';
export const definition = Object.freeze({id: 705, title: 'Отмъстителят на Шангри', family: 'shangri-duel', stateKey: 'sim705', i18nPrefix: 'battlesim705', language: 'bg'});
export let OPPONENTS = [];
export const loadRoster = createRosterLoader(705, 'OPPONENTS', entries => {
  OPPONENTS = entries.map(row => normalizeDuelActor(row));
});
