import { createAerialRoster } from '../../engines/combat-heroes/aerial-roster.js';

export const definition = Object.freeze({
  id: 2311, title: 'Emerald Enchanter', family: 'combat-heroes', stateKey: 'sim2311', i18nPrefix: 'battlesim2311',
});

export const { getRoster, loadRoster } = createAerialRoster(definition.id, 2312);
