import { createSamsonRoster } from '../../engines/samson/edition.js';

export const definition = Object.freeze({
  id: 4764,
  title: 'Samson',
  language: 'en',
  family: 'samson',
  stateKey: 'sim4764',
  i18nPrefix: 'battlesim4764',
});

export { RULES_REVISION, CHARACTER_FIELDS } from '../../engines/samson/edition.js';
export let ENCOUNTERS = [];
export let DEATH_DESTINATION = null;

export const loadRoster = createSamsonRoster(definition.id, (entries, death) => {
  ENCOUNTERS = entries;
  DEATH_DESTINATION = death;
});

export const encounterFor = section => ENCOUNTERS.find(entry => entry.section === Number(section));
