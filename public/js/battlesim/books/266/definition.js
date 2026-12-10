import { createGiantsRoster } from './roster.js';

export const definition = Object.freeze({
  id: 266, title: 'Shadow of the Giants', family: 'fighting-fantasy',
  stateKey: 'sim266', i18nPrefix: 'battlesim266',
});
export const { getRoster, getSettings, loadRoster } = createGiantsRoster(definition.id);
