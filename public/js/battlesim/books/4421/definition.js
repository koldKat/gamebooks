import {createRosterLoader} from '../../roster-data.js';
import {normalizeEncounter} from '../../engines/valsorth/combat.js';

export const definition = Object.freeze({id: 4421, title: 'The Silver Gauntlet Challenge', family: 'valsorth',
  stateKey: 'sim4421', i18nPrefix: 'battlesim4421'});
export const encounters = [];
export const loadRoster = createRosterLoader(definition.id, definition.family, rows => {
  const entries = rows.map(normalizeEncounter);
  if (entries.length !== 66 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error('Incomplete combat roster');
  encounters.splice(0, encounters.length, ...entries);
});
