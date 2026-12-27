import { definition as original } from '../857/definition.js';
import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  ...original,
  id: 4818,
  title: "The Emerald Mountain",
  language: 'en',
  stateKey: 'sim4818',
  i18nPrefix: 'battlesim4818',
});

export let ENCOUNTERS = [];
export const loadRoster = createRosterLoader(definition.id, 'ENCOUNTERS', entries => { ENCOUNTERS = entries; });

export function encounterPreset(id) {
  const encounter = ENCOUNTERS.find(row => row.id === String(id));
  if (!encounter) throw new RangeError('Unknown encounter');
  return structuredClone(encounter);
}
