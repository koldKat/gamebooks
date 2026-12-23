import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({ id: 4698, title: 'Son of the Desert', family: 'son-of-the-desert', stateKey: 'sim4698', i18nPrefix: 'battlesim4698', language: 'en' });

export let POSITIONS = Object.freeze({});
export const DESERT_RULES = {};
export const loadRoster = createRosterLoader(4698, 'POSITIONS', entries => {
  const rules = entries.find(entry => entry.support)?.support.rules;
  if (!rules) throw new Error('Incomplete Son of the Desert settings');
  POSITIONS = Object.freeze(Object.fromEntries(entries.map(({ key, rule }) => [key, rule])));
  Object.assign(DESERT_RULES, rules);
});
