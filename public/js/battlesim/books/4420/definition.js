import {createRosterLoader} from '../../roster-data.js';
import {normalizeEncounter} from '../../engines/valsorth/combat.js';

export const definition = Object.freeze({id: 4420, title: 'El desafío del guantelete de plata', family: 'valsorth',
  stateKey: 'sim4420', i18nPrefix: 'battlesim4420'});
export const encounters = [];
export const loadRoster = createRosterLoader(definition.id, definition.family, rows => {
  const entries = rows.map(normalizeEncounter);
  if (entries.length !== 66 || new Set(entries.map(entry => entry.key)).size !== entries.length) throw new Error('Incomplete combat roster');
  encounters.splice(0, encounters.length, ...entries);
});
