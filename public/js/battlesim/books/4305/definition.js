import { createFabledRoster } from '../../engines/fabled-lands/roster.js';

export const definition = Object.freeze({
  id: 4305,
  title: 'През кървавочервеното море',
  family: 'fabled-lands',
  stateKey: 'sim4305',
  i18nPrefix: 'battlesim4305',
  language: 'bg',
});

export const roster = createFabledRoster(definition.id);
export const { loadRoster } = roster;
