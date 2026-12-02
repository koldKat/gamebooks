import { createAerialRoster } from '../../engines/combat-heroes/aerial-roster.js';

export const definition = Object.freeze({
  id: 2312, title: 'Scarlet Sorcerer', family: 'combat-heroes', stateKey: 'sim2312', i18nPrefix: 'battlesim2312',
});

export const { getRoster, loadRoster } = createAerialRoster(definition.id, 2311);
