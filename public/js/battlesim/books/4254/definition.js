import { definition as source } from '../337/definition.js';
import { createMagnakaiRosterLoader } from '../../engines/lone-wolf/magnakai-catalog.js';

export const definition = Object.freeze({
  ...source,
  id: 4254,
  title: 'Властелинът на смъртта от Иксия',
  stateKey: 'sim4254',
  i18nPrefix: 'battlesim4254',
});

export let ENCOUNTERS = [];
export let ENCOUNTER_RULES = {};
export let COMBAT_TABLE = [];
export const loadRoster = createMagnakaiRosterLoader(definition, catalog => {
  COMBAT_TABLE = catalog.table;
  ENCOUNTERS = catalog.encounters;
  ENCOUNTER_RULES = catalog.rules;
});
