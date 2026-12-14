import {createRosterLoader} from '../../roster-data.js';

export const definition = Object.freeze({
  id: 611, title: 'Jailbreak', family: 'shadow-thief', stateKey: 'sim611', i18nPrefix: 'battlesim611',
});

export function createJailbreakRoster(bookId) {
  let encounters;
  return {
    getEncounters: () => encounters,
    loadRoster: createRosterLoader(bookId, 'SHADOW_THIEF', rows => {
      if (rows.length !== 12 || new Set(rows.map(row => row.section)).size !== rows.length ||
          rows.some(row => !row.enemies?.length)) {
        throw new RangeError('Incomplete Jailbreak encounter catalog');
      }
      encounters = rows;
    }),
  };
}

export const {getEncounters, loadRoster} = createJailbreakRoster(definition.id);
