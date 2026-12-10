import { createTigerRoster } from '../../engines/way-of-the-tiger/roster.js';

export const definition = Object.freeze({
  id: 70,
  title: 'Отмъстител!',
  family: 'way-of-the-tiger',
  stateKey: 'sim70',
  i18nPrefix: 'battlesim70',
  panelLanguage: 'bg',
});

export const { loadRoster, getEncounters } = createTigerRoster(definition.id);
