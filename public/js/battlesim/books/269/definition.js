import { createWonderlandRoster } from '../../engines/wonderland/roster.js';

export const definition = Object.freeze({
  id: 269,
  title: 'Алиса в страната на кошмарите',
  family: 'wonderland',
  stateKey: 'sim269',
  i18nPrefix: 'battlesim269',
  language: 'bg',
});

export const roster = createWonderlandRoster(definition.id);
export const { loadRoster } = roster;
