import {createRosterLoader} from '../../roster-data.js';

export const definition = Object.freeze({
  id: 613, title: 'Heroes', family: 'shadow-thief', stateKey: 'sim613',
  i18nPrefix: 'battlesim613', extendedRules: true, mountedCombat: true,
});

export function createHeroesRoster(bookId) {
  let encounters;
  return {
    getEncounters: () => encounters,
    loadRoster: createRosterLoader(bookId, 'SHADOW_THIEF', rows => {
      if (!rows.some(row => row.mode === 'bael' && row.baelAllies?.length === 5) ||
          new Set(rows.map(row => String(row.section))).size !== rows.length ||
          rows.some(row => !row.enemies?.length)) {
        throw new RangeError('Incomplete Heroes encounter catalog');
      }
      encounters = rows;
    }),
  };
}

export const {getEncounters, loadRoster} = createHeroesRoster(definition.id);
