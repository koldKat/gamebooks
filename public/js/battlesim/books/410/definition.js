// Load New Gaia's printed encounter presets from the database.
import {createRosterLoader} from '../../roster-data.js';
import {startAltimerFight} from '../../engines/altimer/core.js';
export const definition = Object.freeze({id: 410, title: 'New Gaia', family: 'altimer',
  stateKey: 'sim410', i18nPrefix: 'battlesim410', equipment: true, firstBookTechniques: false});
export function validateNewGaiaRoster(rows) {
  if (rows.length !== 31 || new Set(rows.map(row => row.key)).size !== 31) throw RangeError('Incomplete combat roster');
  for (const row of rows) {
    if (!/^[1-9]\d*$/.test(row.section) || !Array.isArray(row.sourceNotes)
        || row.sourceNotes.some(note => typeof note !== 'string')) throw RangeError('Invalid encounter notes');
    startAltimerFight({name: 'Player', body: 2, hp: 1}, row,
      {sucker: row.options?.sucker, supportDamage: row.options?.supportDamage});
    const penalty = row.options?.attackPenalty ?? 0;
    if (!Number.isSafeInteger(penalty) || Math.abs(penalty) > 1000) throw RangeError('Invalid printed modifier');
  }
  return structuredClone(rows);
}

export let ENCOUNTERS = [];
export const loadRoster = createRosterLoader(definition.id, 'ENCOUNTERS', rows => {
  ENCOUNTERS = validateNewGaiaRoster(rows);
});
