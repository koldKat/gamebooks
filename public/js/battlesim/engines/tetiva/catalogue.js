import { createRosterLoader } from '../../roster-data.js';
import { tetivaEncounter as resolveTetivaEncounter } from '../tetiva.js';

// Ratings, turn order and encounter exceptions come from each edition's roster.
export const DAMAGE_CAP = 24;
export function createEncounterData(id) {
  let effects = {};
  const loadRoster = createRosterLoader(id, 'ENCOUNTER_RULES', entries => {
    effects = Object.fromEntries(entries.map(entry => [entry.section, entry.effects]));
  });
  return {
    loadRoster,
    resolve: section => resolveTetivaEncounter(section, effects),
    get rules() { return effects; },
  };
}
