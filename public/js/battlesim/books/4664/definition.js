import { createBeetleRosterLoader } from '../../engines/laregod-house/core.js';

export const definition = Object.freeze({ id: 4664, title: 'The House of the Beetle',
  family: 'laregod-house', stateKey: 'sim4664', i18nPrefix: 'battlesim4664', language: 'en' });
export const loadRoster = createBeetleRosterLoader(definition.id);
