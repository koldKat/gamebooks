import { createFireWolfCatalog } from '../../engines/demonspawn/fire-wolf-encounters.js';

export const definition = Object.freeze({
  id: 4284,
  title: 'Огнен*вълк',
  family: 'demonspawn',
  language: 'bg',
  stateKey: 'sim4284',
  i18nPrefix: 'battlesim4284',
  combatOnly: true,
});

export const catalog = createFireWolfCatalog(definition.id);
export const { loadRoster } = catalog;
