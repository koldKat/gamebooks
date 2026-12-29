import { createRosterLoader } from '../../roster-data.js';

// Printed encounters and lookup data for Shadows of Doom.
export const definition = Object.freeze({
  id: 903, title: 'Сенки от Ада', family: 'code-cards',
  stateKey: 'sim903', i18nPrefix: 'battlesim903',
});

// + victory, - wounded, . unresolved; rows A-J, columns 1-5.
export const LOOKUP_ROWS = Object.freeze([".-...","-..+.","..-.+","..+--",".+-.-","+..-.","-.--.","..+..","++-.-",".-.-+"]);

export const SOURCE_IMAGES = Object.freeze({
  "lookup": "/api/books/903/reading-images/3f98748335a1c0ccbb77e919fad999d2c50e049c2c89ebe68cf93518959c5c5d.jpg",
  "legend": "/api/books/903/reading-images/29f25c0857d581076c7b36ecf6a248b63fdc4323ee718d4a176e7990126ddf33.jpg"
});

export let ENCOUNTERS = Object.freeze([]);
export const loadRoster = createRosterLoader(903, 'ENCOUNTERS', entries => {
  ENCOUNTERS = Object.freeze(entries.map(row => Object.freeze(row)));
});
