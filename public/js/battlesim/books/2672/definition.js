import { createSixActionsRosterLoader } from '../../engines/six-actions/roster.js';

export const definition = Object.freeze({ id: 2672, title: 'Viet Rampage', family: 'six-actions',
  stateKey: 'sim2672', i18nPrefix: 'battlesim2672', language: 'en' });
export const loadRoster = createSixActionsRosterLoader(definition.id);
