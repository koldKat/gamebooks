// Identify the optional final duel and load its four source presets from the database.
import {createRosterLoader} from '../../roster-data.js';

export function createFinalDuelEdition(id, title, language) {
  const definition = Object.freeze({id, title, language, family:'viking-wrath',
    stateKey:'sim' + id, i18nPrefix:'battlesim' + id});
  const encounters = [];
  const loadRoster = createRosterLoader(id, 'CATALOG', rows => {
    if (rows.length !== 4 || new Set(rows.map(row => row.key)).size !== 4
        || rows.some(row => !Number.isSafeInteger(row.strength) || row.strength < 1
          || !Number.isSafeInteger(row.energy) || row.energy < 1 || !row.name)) {
      throw new Error('Incomplete duel roster');
    }
    encounters.splice(0, encounters.length, ...rows);
  });
  return {definition, encounters, loadRoster};
}
