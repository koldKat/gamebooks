import { definition as source } from '../335/definition.js';
import { createMagnakaiRosterLoader } from '../../engines/lone-wolf/magnakai-catalog.js';

export const definition = Object.freeze({
  ...source,
  id: 4252,
  title: 'Мрачният кръстоносен поход',
  stateKey: 'sim4252',
  i18nPrefix: 'battlesim4252',
});

export let ENCOUNTERS = [];
export let ENCOUNTER_RULES = {};
export let COMBAT_TABLE = [];
export const loadRoster = createMagnakaiRosterLoader(definition, catalog => {
  COMBAT_TABLE = catalog.table;
  ENCOUNTERS = catalog.encounters;
  ENCOUNTER_RULES = catalog.rules;
});
