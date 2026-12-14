import {createRosterLoader} from '../../roster-data.js';

export const definition = Object.freeze({
  id: 612, title: 'Hunted', family: 'shadow-thief', stateKey: 'sim612',
  i18nPrefix: 'battlesim612', extendedRules: true,
});

export function createHuntedRoster(bookId) {
  let encounters;
  return {
    getEncounters: () => encounters,
    loadRoster: createRosterLoader(bookId, 'SHADOW_THIEF', rows => {
      if (rows.length !== 13 || new Set(rows.map(row => row.section)).size !== rows.length ||
          rows.some(row => !row.enemies?.length)) {
        throw new RangeError('Incomplete Hunted encounter catalog');
      }
      encounters = rows;
    }),
  };
}

export const {getEncounters, loadRoster} = createHuntedRoster(definition.id);
