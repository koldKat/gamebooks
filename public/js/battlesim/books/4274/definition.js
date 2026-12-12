import { definition as original, validateAltimerRoster } from '../409/definition.js';
import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  ...original,
  id: 4274,
  title: 'Алтимър',
  stateKey: 'sim4274',
  i18nPrefix: 'battlesim4274',
});

export let ENCOUNTERS = [];
export const loadRoster = createRosterLoader(definition.id, 'ENCOUNTERS', rows => {
  ENCOUNTERS = validateAltimerRoster(rows);
});
