import { createRosterLoader } from '../../roster-data.js';

export function createTigerRoster(bookId) {
  let encounters = [];
  const loadRoster = createRosterLoader(bookId, 'TIGER_ENCOUNTERS', entries => {
    for (const entry of entries) {
      if (!entry.name || !Array.isArray(entry.opponents) || !entry.opponents.length) {
        throw new Error('Invalid Way of the Tiger encounter');
      }
    }
    encounters = entries;
  });
  return { loadRoster, getEncounters: () => encounters };
}
