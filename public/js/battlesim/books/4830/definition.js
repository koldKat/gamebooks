import { createRosterLoader } from '../../roster-data.js';

// Book identity and declarative defaults; no DOM or saved-state access.
export const definition = Object.freeze({
  "id": 4830,
  "title": "The Ringlas Saga",
  "family": "ringlas-saga",
  "stateKey": "sim4830",
  "i18nPrefix": "battlesim4830"
});

export let ROSTER = [];
export const loadRoster = createRosterLoader(4830, 'ROSTER', entries => { ROSTER = entries; });
