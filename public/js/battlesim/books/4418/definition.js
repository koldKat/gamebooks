import {createRosterLoader} from '../../roster-data.js';
import {normalizeEncounter} from '../../engines/drama-check/combat.js';

export const definition = Object.freeze({id: 4418, title: 'Cuando vengan a por mí', family: 'drama-check',
  stateKey: 'sim4418', i18nPrefix: 'battlesim4418'});
export const encounters = [];
export const loadRoster = createRosterLoader(definition.id, definition.family, rows => {
  const entries = rows.map(normalizeEncounter);
  if (entries.length !== 74 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error('Incomplete combat roster');
  encounters.splice(0, encounters.length, ...entries);
});
