import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  "id": 760,
  "title": "Бойците на Европа",
  "family": "europa",
  "stateKey": "sim760",
  "i18nPrefix": "battlesim760",
  "language": "bg"
});

export let ROSTER = [];
export const loadRoster = createRosterLoader(definition.id, 'ROSTER', entries => {
  ROSTER = entries;
});
