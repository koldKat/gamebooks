import { definition as original } from '../860/definition.js';
import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  ...original,
  id: 4821,
  title: "House of Death",
  language: 'en',
  stateKey: 'sim4821',
  i18nPrefix: 'battlesim4821',
});

export let ENCOUNTERS = Object.freeze([]);
export const HOUSE_RULES = {};
export const loadRoster = createRosterLoader(definition.id, 'ENCOUNTERS', rows => {
  const rules = rows.find(row => row.support)?.support.rules;
  if (!rules) throw new Error('Incomplete House of Death settings');
  Object.assign(HOUSE_RULES, rules);
  ENCOUNTERS = Object.freeze(rows.map(({support,...row}) => row));
});
