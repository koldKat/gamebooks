import { createDeadOfNightRoster, definition as source } from '../236/definition.js';

export const definition = Object.freeze({
  ...source,
  id: 4214,
  title: 'В мъртвата нощ',
  stateKey: 'sim4214',
  i18nPrefix: 'battlesim4214',
  language: 'bg',
});

export const rosterRules = createDeadOfNightRoster(definition.id);
export const { loadRoster } = rosterRules;
