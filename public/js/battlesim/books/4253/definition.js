import { definition as source } from '../336/definition.js';
import { createMagnakaiRosterLoader } from '../../engines/lone-wolf/magnakai-catalog.js';

export const definition = Object.freeze({
  ...source,
  id: 4253,
  title: 'Наследството на Вашна',
  stateKey: 'sim4253',
  i18nPrefix: 'battlesim4253',
});

export let ENCOUNTERS = [];
export let ENCOUNTER_RULES = {};
export let COMBAT_TABLE = [];
export const loadRoster = createMagnakaiRosterLoader(definition, catalog => {
  COMBAT_TABLE = catalog.table;
  ENCOUNTERS = catalog.encounters;
  ENCOUNTER_RULES = catalog.rules;
});
