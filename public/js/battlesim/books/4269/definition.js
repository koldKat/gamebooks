import { createPharaohRosterLoader, definition as source } from '../390/definition.js';

export const definition = Object.freeze({
  ...source,
  id: 4269,
  title: 'Проклятието на фараона',
  stateKey: 'sim4269',
  i18nPrefix: 'battlesim4269',
});

export let ENCOUNTERS = [];
export const loadRoster = createPharaohRosterLoader(definition.id, encounters => { ENCOUNTERS = encounters; });
