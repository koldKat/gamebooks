// Book identity and declarative defaults; no DOM or saved-state access.
import { createRosterLoader } from '../../roster-data.js';
export const definition = Object.freeze({
  "id": 4834,
  "title": "Space Giant",
  "family": "galactic-giant",
  "stateKey": "sim4834",
  "i18nPrefix": "battlesim4834"
});
export let ROSTER = [];
export const loadRoster = createRosterLoader(4834, 'ROSTER', rows => { ROSTER = rows; });
