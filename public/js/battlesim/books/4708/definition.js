import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 4708,
  title: 'Arena',
  family: 'arena-tournament',
  stateKey: 'sim4708',
  language: 'en',
});

export let opponents = [];
export const loadRoster = createRosterLoader(4708, 'ARENA_TOURNAMENT', entries => { opponents = entries; });
