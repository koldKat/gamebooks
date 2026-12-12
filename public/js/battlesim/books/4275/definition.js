import { definition as original, validateNewGaiaRoster } from '../410/definition.js';
import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  ...original,
  id: 4275,
  title: 'Нова Гея',
  stateKey: 'sim4275',
  i18nPrefix: 'battlesim4275',
});

export let ENCOUNTERS = [];
export const loadRoster = createRosterLoader(definition.id, 'ENCOUNTERS', rows => {
  ENCOUNTERS = validateNewGaiaRoster(rows);
});
