import { createDeadpoolRosterLoader } from '../601/definition.js';

export const definition = Object.freeze({
  id: 4002,
  title: 'Ти (не) си Дедпул',
  family: 'marvel-multiverse-missions',
  stateKey: 'sim4002',
  i18nPrefix: 'battlesim4002',
});

export const encounters = [];
export const loadRoster = createDeadpoolRosterLoader(definition.id, encounters);
