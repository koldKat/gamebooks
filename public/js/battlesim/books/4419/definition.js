import {createRosterLoader} from '../../roster-data.js';
import {normalizeEncounter} from '../../engines/drama-check/combat.js';

export const definition = Object.freeze({id: 4419, title: 'When They Come for Me', family: 'drama-check',
  stateKey: 'sim4419', i18nPrefix: 'battlesim4419'});
export const encounters = [];
export const loadRoster = createRosterLoader(definition.id, definition.family, rows => {
  const entries = rows.map(normalizeEncounter);
  if (entries.length !== 74 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error('Incomplete combat roster');
  encounters.splice(0, encounters.length, ...entries);
});
