import {createRosterLoader} from '../../roster-data.js';
import {normalizeEncounter} from '../../engines/drama-check/combat.js';

export const definition = Object.freeze({id: 4405, title: 'Когато дойдат за мен', family: 'drama-check',
  stateKey: 'sim4405', i18nPrefix: 'battlesim4405'});
export const encounters = [];
export const loadRoster = createRosterLoader(definition.id, definition.family, rows => {
  const entries = rows.map(normalizeEncounter);
  if (entries.length !== 74 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error('Incomplete combat roster');
  encounters.splice(0, encounters.length, ...entries);
});
