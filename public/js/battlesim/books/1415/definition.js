import {createRosterLoader} from '../../roster-data.js';
import {normalizeEncounter} from '../../engines/slang/combat.js';

export const definition = Object.freeze({id: 1415, title: 'Паднали ангели', family: 'slang',
  stateKey: 'sim1415', i18nPrefix: 'battlesim1415'});
export const encounters = [];
export const loadRoster = createRosterLoader(definition.id, definition.family, rows => {
  const entries = rows.map(normalizeEncounter);
  if (entries.length !== 42 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error('Incomplete combat roster');
  encounters.splice(0, encounters.length, ...entries);
});
