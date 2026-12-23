import { createPoliceRosterLoader } from '../../engines/virtual-police/roster.js';

export const definition = Object.freeze({ id: 4662, title: 'Virtual Police',
  family: 'virtual-police', stateKey: 'sim4662', i18nPrefix: 'battlesim4662', language: 'en' });
export const loadRoster = createPoliceRosterLoader(definition.id);
