import { createOrcRosterLoader } from '../../engines/orc-power/roster.js';

export const definition = Object.freeze({ id: 4674, title: 'The Power of the Orcs', family: 'orc-power',
  stateKey: 'sim4674', i18nPrefix: 'battlesim4674', language: 'en' });
export const loadRoster = createOrcRosterLoader(definition.id);
