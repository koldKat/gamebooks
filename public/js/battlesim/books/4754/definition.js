import { createRosterLoader } from '../../roster-data.js';
import { kungFuLegacyAction } from '../../engines/kung-fu.js';

// Book identity and declarative defaults; no DOM or saved-state access.
export const definition = Object.freeze({
  "id": 4754,
  "title": "The Kung Fu Fighters",
  "family": "kung-fu",
  "language": "en",
  "stateKey": "sim4754",
  "i18nPrefix": "battlesim4754"
});

export const PLAYER_STAT_KEYS = [
  ['leg',      'battlesim4754.stat.leg'],
  ['hand',     'battlesim4754.stat.hand'],
  ['power',    'battlesim4754.stat.power'],
  ['defense',  'battlesim4754.stat.defense'],
  ['calm',     'battlesim4754.stat.calm'],
  ['tactics',  'battlesim4754.stat.tactics'],
  ['reflex',   'battlesim4754.stat.reflex'],
  ['speed',    'battlesim4754.stat.speed'],
];

export let ROSTER = [];
export const loadRoster = createRosterLoader(4754, 'ROSTER', entries => {
  ROSTER = entries.map(profile => ({...profile, pattern(round) {
    return kungFuLegacyAction(profile, round);
  }}));
});
