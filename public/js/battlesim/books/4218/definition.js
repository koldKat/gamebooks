import { createShadowRulesLoader, definition as source } from '../240/definition.js';

export const definition = Object.freeze({
  ...source,
  id: 4218,
  title: 'Легенда за воините на сянката',
  stateKey: 'sim4218',
  i18nPrefix: 'battlesim4218',
  language: 'bg',
});

export const SHADOW_RULES = {};
export const loadRoster = createShadowRulesLoader(definition.id, SHADOW_RULES);
