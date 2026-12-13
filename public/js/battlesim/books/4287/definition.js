import { createAncientEvilCatalog } from '../../engines/demonspawn/ancient-evil-roster.js';

export const definition = Object.freeze({
  id: 4287,
  title: 'Древното зло',
  family: 'demonspawn',
  language: 'bg',
  stateKey: 'sim4287',
  i18nPrefix: 'battlesim4287',
  combatOnly: true,
});

export const catalog = createAncientEvilCatalog(definition.id);
export const { loadRoster } = catalog;
