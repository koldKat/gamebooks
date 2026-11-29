import {createRosterLoader} from '../../roster-data.js';

export const definition = Object.freeze({
  id: 613, title: 'Heroes', family: 'shadow-thief', stateKey: 'sim613',
  i18nPrefix: 'battlesim613', extendedRules: true, mountedCombat: true,
});

let encounters;
export const getEncounters = () => encounters;
export const loadRoster = createRosterLoader(definition.id, 'SHADOW_THIEF', rows => {
  if (!rows.some(row => row.mode === 'bael' && row.baelAllies?.length === 5) ||
      new Set(rows.map(row => String(row.section))).size !== rows.length ||
      rows.some(row => !row.enemies?.length)) {
    throw new RangeError('Incomplete Heroes encounter catalog');
  }
  encounters = rows;
});
