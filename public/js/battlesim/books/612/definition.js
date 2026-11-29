import {createRosterLoader} from '../../roster-data.js';

export const definition = Object.freeze({
  id: 612, title: 'Hunted', family: 'shadow-thief', stateKey: 'sim612',
  i18nPrefix: 'battlesim612', extendedRules: true,
});

let encounters;
export const getEncounters = () => encounters;
export const loadRoster = createRosterLoader(definition.id, 'SHADOW_THIEF', rows => {
  if (rows.length !== 13 || new Set(rows.map(row => row.section)).size !== rows.length ||
      rows.some(row => !row.enemies?.length)) {
    throw new RangeError('Incomplete Hunted encounter catalog');
  }
  encounters = rows;
});
