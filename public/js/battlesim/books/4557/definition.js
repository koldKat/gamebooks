import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({ id: 4557, title: 'A Shadow Is Born', family: 'chronicles-of-orm', language: 'en', stateKey: 'sim4557', i18nPrefix: 'battlesim4557' });

let ENEMY_MODE = {}, ENEMY_STATS = {}, ENEMY_STOP_RULES = {};
export const loadRoster = createRosterLoader(definition.id, 'ENEMY_PROFILES', entries => {
  ENEMY_MODE = Object.fromEntries(entries.map(entry => [entry.name, entry.mode]));
  ENEMY_STATS = Object.fromEntries(entries.map(entry => [entry.name, entry.stats]));
  ENEMY_STOP_RULES = Object.fromEntries(entries.filter(entry => entry.stopRule).map(entry => [entry.name, entry.stopRule]));
});
export const readRoster = () => ({ ENEMY_MODE, ENEMY_STATS, ENEMY_STOP_RULES });
