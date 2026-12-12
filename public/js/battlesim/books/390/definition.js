// Load Curse of the Pharaoh's printed encounter charts from the database.
import {createRosterLoader} from '../../roster-data.js';
import {normalizeDragonEncounter} from '../../engines/golden-dragon/core.js';
export const definition = Object.freeze({id:390, title:'Curse of the Pharaoh', family:'golden-dragon', stateKey:'sim390', i18nPrefix:'battlesim390', allowRollModifier:false});
export function createPharaohRosterLoader(bookId, install) {
  return createRosterLoader(bookId, 'ENCOUNTERS', rows => {
    if (rows.length !== 35 || new Set(rows.map(row => row.key)).size !== 35) throw new RangeError('Incomplete combat roster');
    const encounters = rows.map(normalizeDragonEncounter);
    if (encounters.some(row => !/^[1-9]\d*$/.test(row.section) || !Array.isArray(row.sourceNotes)
        || row.sourceNotes.some(note => typeof note !== 'string'))) throw new RangeError('Invalid source encounter');
    install(encounters);
  });
}
export let ENCOUNTERS = [];
export const loadRoster = createPharaohRosterLoader(definition.id, encounters => { ENCOUNTERS = encounters; });
