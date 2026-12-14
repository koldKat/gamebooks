import { createWarTornRoster } from '../../engines/fabled-lands/roster.js';

export const definition = Object.freeze({
  id: 4303,
  title: 'Разкъсаното от войната кралство',
  family: 'fabled-lands',
  stateKey: 'sim4303',
  i18nPrefix: 'battlesim4303',
  language: 'bg',
});

export const roster = createWarTornRoster(definition.id);
export const { loadRoster } = roster;
