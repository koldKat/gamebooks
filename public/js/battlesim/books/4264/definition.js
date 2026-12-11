import { definition as source } from '../347/definition.js';
import { createMagnakaiRosterLoader } from '../../engines/lone-wolf/magnakai-catalog.js';

export const definition = Object.freeze({
  ...source,
  id: 4264,
  title: 'Вампириум',
  stateKey: 'sim4264',
  i18nPrefix: 'battlesim4264',
});

export let ENCOUNTERS = [];
export let ENCOUNTER_RULES = {};
export let COMBAT_TABLE = [];
export const loadRoster = createMagnakaiRosterLoader(definition, catalog => {
  COMBAT_TABLE = catalog.table;
  ENCOUNTERS = catalog.encounters;
  ENCOUNTER_RULES = catalog.rules;
});
