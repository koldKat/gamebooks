// Book identity and declarative defaults; no DOM or saved-state access.
import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  "id": 526,
  "title": "The Castle of Darkness",
  "family": "grailquest",
  "stateKey": "sim526",
  "i18nPrefix": "battlesim526"
});

export const DEFAULT_HIT_REQ = 7;

export const UNCONSCIOUS_AT = 5;

export const sourceDefinition = Object.freeze({
  ...definition,
  overlayKey: 'sim526-source',
  i18nPrefix: 'battlesim526.castle',
  externalLauncher: true,
});

export let ENCOUNTERS = Object.freeze([]);
export const loadRoster = createRosterLoader(definition.id, 'CASTLE_COMBAT', rows => {
  ENCOUNTERS = Object.freeze(rows);
});
