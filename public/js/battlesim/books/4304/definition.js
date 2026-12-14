import { createFabledRoster } from '../../engines/fabled-lands/roster.js';

export const definition = Object.freeze({
  id: 4304,
  title: 'Градове на злато и слава',
  family: 'fabled-lands',
  stateKey: 'sim4304',
  i18nPrefix: 'battlesim4304',
  language: 'bg',
});

export const roster = createFabledRoster(definition.id);
export const { loadRoster } = roster;
