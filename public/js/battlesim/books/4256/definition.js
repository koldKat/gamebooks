import { definition as source } from '../339/definition.js';
import { createMagnakaiRosterLoader } from '../../engines/lone-wolf/magnakai-catalog.js';

export const definition = Object.freeze({
  ...source,
  id: 4256,
  title: 'Проклятието на вълка',
  stateKey: 'sim4256',
  i18nPrefix: 'battlesim4256',
});

export let ENCOUNTERS = [];
export let ENCOUNTER_RULES = {};
export let COMBAT_TABLE = [];
export const loadRoster = createMagnakaiRosterLoader(definition, catalog => {
  COMBAT_TABLE = catalog.table;
  ENCOUNTERS = catalog.encounters;
  ENCOUNTER_RULES = catalog.rules;
});
