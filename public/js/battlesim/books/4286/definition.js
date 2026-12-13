import { createDemondoomCatalog } from '../../engines/demonspawn/demondoom-encounters.js';

export const definition = Object.freeze({
  id: 4286,
  title: 'Гибелта на демоните',
  family: 'demonspawn',
  language: 'bg',
  stateKey: 'sim4286',
  i18nPrefix: 'battlesim4286',
  combatOnly: true,
});

export const catalog = createDemondoomCatalog(definition.id);
export const { loadRoster } = catalog;
