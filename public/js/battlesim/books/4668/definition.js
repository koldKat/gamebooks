import { createSpaceScoutRosterLoader } from '../../engines/space-scout/core.js';

export const definition = Object.freeze({ id: 4668, title: 'Space Scout', family: 'space-scout',
  stateKey: 'sim4668', i18nPrefix: 'battlesim4668', language: 'en' });
export const loadRoster = createSpaceScoutRosterLoader(definition.id);
