import { createRosterLoader } from '../../roster-data.js';

// Printed encounters and lookup data for Shadows of Doom.
export const definition = Object.freeze({
  id: 2747, title: "Shadows of Doom", family: 'code-cards',
  stateKey: 'sim2747', i18nPrefix: 'battlesim2747',
});

// + victory, - wounded, . unresolved; rows A-J, columns 1-5.
export let LOOKUP_ROWS = Object.freeze([]);

export const SOURCE_IMAGES = Object.freeze({
  "lookup": "/api/books/2747/reading-images/ed71d5ed212bab5598d0bcc48b5e0b4d2199548042500315fa0916210143f128.jpg",
  "legend": "/api/books/2747/reading-images/02866b8a22d93c91a07df4396313eaaca035d59acc5852279c708fe3d23bd8c5.jpg"
});

export let ENCOUNTERS = Object.freeze([]);
export const loadRoster = createRosterLoader(2747, 'ENCOUNTERS', entries => {
  const lookup = entries[0]?.lookup;
  if (entries.length !== 18 || !Array.isArray(lookup) || lookup.length !== 10
      || !lookup.every(row => /^[.+-]{5}$/.test(row))) throw new Error('Invalid Battle Chart');
  LOOKUP_ROWS = Object.freeze([...lookup]);
  ENCOUNTERS = Object.freeze(entries.map(row => Object.freeze(row)));
});
