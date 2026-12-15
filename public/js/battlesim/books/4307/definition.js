import { createFabledRoster } from '../../engines/fabled-lands/roster.js';

export const definition = Object.freeze({
  id: 4307,
  title: 'Дворът на скритите лица',
  family: 'fabled-lands',
  stateKey: 'sim4307',
  i18nPrefix: 'battlesim4307',
  language: 'bg',
});

export const roster = createFabledRoster(definition.id);
export const { loadRoster } = roster;
