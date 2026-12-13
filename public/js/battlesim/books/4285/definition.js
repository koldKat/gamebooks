import { createCryptsCatalog } from '../../engines/demonspawn/crypts-of-terror-encounters.js';

export const definition = Object.freeze({
  id: 4285,
  title: 'Криптите на ужаса',
  family: 'demonspawn',
  language: 'bg',
  stateKey: 'sim4285',
  i18nPrefix: 'battlesim4285',
  combatOnly: true,
});

export const catalog = createCryptsCatalog(definition.id);
export const { loadRoster } = catalog;
