import { createRosterLoader } from '../../roster-data.js';
// Book identity and declarative defaults; no DOM or saved-state access.
export const definition = Object.freeze({
  "id": 4837,
  "title": "A Dragon in the Cellar",
  "family": "cellar-dragon",
  "stateKey": "sim4837",
  "i18nPrefix": "battlesim4837"
});

export const SWORDS = [
  { id: 'firfeld', nameKey: 'battlesim4837.sword.firfeld' },
  { id: 'laim',    nameKey: 'battlesim4837.sword.laim' },
  { id: 'istrin',  nameKey: 'battlesim4837.sword.istrin' },
];

export let ROSTER = [];
export const ENCOUNTER_SETTINGS = {};
export const loadRoster = createRosterLoader(4837, 'ROSTER', rows => {
  if (rows.some(row => row.special && !row.support?.[row.special])) throw new Error('Incomplete Cellar Dragon settings');
  Object.assign(ENCOUNTER_SETTINGS, Object.fromEntries(rows.map(row => [row.id, row.support ?? {}])));
  ROSTER = rows.map(({support,...row}) => row);
});
