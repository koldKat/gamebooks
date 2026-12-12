import { createShadowKeepRosterLoader, definition as source } from '../388/definition.js';

export const definition = Object.freeze({
  ...source,
  id: 4268,
  title: 'Владетелят на Сенчестата крепост',
  stateKey: 'sim4268',
  i18nPrefix: 'battlesim4268',
});

export let ENCOUNTERS = [];
export const loadRoster = createShadowKeepRosterLoader(definition.id, encounters => { ENCOUNTERS = encounters; });
