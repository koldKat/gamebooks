import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({id: 2675, title: 'KGB Doublecross', family: 'lucas-grey', language: 'en', stateKey: 'sim2675', i18nPrefix: 'battlesim2675'});
export {RULES_REVISION, HEALTH_BONUS, COVER_BONUS} from '../../engines/lucas-grey/rules.js';

export let ENCOUNTERS = Object.freeze([]);
export const loadRoster = createRosterLoader(2675, 'ENCOUNTERS', entries => {
  ENCOUNTERS = Object.freeze(entries.map(row => Object.freeze(row)));
});

export function encounterPreset(id) {
  const row = ENCOUNTERS.find(entry => entry.id === String(id));
  if (!row) throw new RangeError('Unknown encounter');
  return structuredClone(row);
}
