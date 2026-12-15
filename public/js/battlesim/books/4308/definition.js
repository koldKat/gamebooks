import { createFabledRoster } from '../../engines/fabled-lands/roster.js';

export const definition = Object.freeze({
  id: 4308,
  title: 'Господарите на изгряващото слънце',
  family: 'fabled-lands',
  stateKey: 'sim4308',
  i18nPrefix: 'battlesim4308',
  language: 'bg',
});

export const roster = createFabledRoster(definition.id);
export const { loadRoster } = roster;
