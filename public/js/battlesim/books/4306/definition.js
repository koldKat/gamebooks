import { createFabledRoster } from '../../engines/fabled-lands/roster.js';

export const definition = Object.freeze({
  id: 4306,
  title: 'Равнините на виещия мрак',
  family: 'fabled-lands',
  stateKey: 'sim4306',
  i18nPrefix: 'battlesim4306',
  language: 'bg',
});

export const roster = createFabledRoster(definition.id);
export const { loadRoster } = roster;
