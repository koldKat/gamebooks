import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 714,
  title: 'Арена',
  family: 'arena-tournament',
  stateKey: 'sim714',
  language: 'bg',
});

export let opponents = [];
export const loadRoster = createRosterLoader(714, 'ARENA_TOURNAMENT', entries => {
  opponents = entries.map(entry => ({ ...entry, name: entry.nameBg }));
});
