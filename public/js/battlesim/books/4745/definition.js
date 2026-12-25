import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  "id": 4745,
  "title": "The Fighters of Europa",
  "family": "europa",
  "stateKey": "sim4745",
  "i18nPrefix": "battlesim4745",
  "language": "en"
});

export let ROSTER = [];
export const loadRoster = createRosterLoader(definition.id, 'ROSTER', entries => {
  ROSTER = entries;
});
