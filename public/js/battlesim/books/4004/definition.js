import { createMoonKnightRosterLoader, customRules } from '../603/definition.js';

export const definition = Object.freeze({
  id: 4004,
  title: 'Лунният рицар: Епохата на Анубис',
  family: 'marvel-multiverse-missions',
  stateKey: 'sim4004',
  i18nPrefix: 'battlesim4004',
});

export { customRules };
export const encounters = [];
export const loadRoster = createMoonKnightRosterLoader(definition.id, encounters);
