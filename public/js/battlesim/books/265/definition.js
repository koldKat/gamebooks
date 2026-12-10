import { createSalamonisRoster } from './roster.js';

export const definition = Object.freeze({
  id: 265, title: 'Secrets of Salamonis', family: 'fighting-fantasy',
  stateKey: 'sim265', i18nPrefix: 'battlesim265',
});
export const { getRoster, getSettings, loadRoster } = createSalamonisRoster(definition.id);
