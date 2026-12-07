import { createVaultRosterLoader, definition as source } from '../234/definition.js';

export const definition = Object.freeze({
  ...source,
  id: 4212,
  title: 'Криптата на вампира',
  stateKey: 'sim4212',
  i18nPrefix: 'battlesim4212',
  language: 'bg',
});

export const rules = {};
export const loadRoster = createVaultRosterLoader(definition.id, rules);
