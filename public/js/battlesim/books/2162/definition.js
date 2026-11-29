import {createRosterLoader} from '../../roster-data.js';
import {startFight, validateWeaponTable} from '../../engines/fantom/core.js';

export const definition = Object.freeze({
  id: 2162,
  title: 'The Golem of Brick Lane',
  family: 'fantom',
  stateKey: 'sim2162',
  i18nPrefix: 'battlesim2162',
});

let catalog;
export const getCatalog = () => catalog;
export const loadRoster = createRosterLoader(definition.id, 'FANTOM', ([rules, ...encounters]) => {
  const weapons = validateWeaponTable(rules?.weapons);
  if (!rules.prepared || encounters.length !== 63 || new Set(encounters.map(row => row.section)).size !== encounters.length) {
    throw new RangeError('Incomplete Fantom encounter catalog');
  }
  for (const encounter of encounters) {
    startFight(weapons, {...rules.prepared, weapon:encounter.playerWeapons?.[0] ?? weapons[0].id}, encounter);
  }
  catalog = {weapons, prepared:rules.prepared, encounters};
});
