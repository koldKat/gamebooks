import { createLostSoulsRosterLoader, definition as source } from '../391/definition.js';

export const definition = Object.freeze({
  ...source,
  id: 4270,
  title: 'Замъкът на изгубените души',
  stateKey: 'sim4270',
  i18nPrefix: 'battlesim4270',
});

export let ENCOUNTERS = [];
export const loadRoster = createLostSoulsRosterLoader(definition.id, encounters => { ENCOUNTERS = encounters; });
