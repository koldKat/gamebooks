import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({ id: 4561, title: 'The Prince of Alkyria', family: 'alkiria', language: 'en', stateKey: 'sim4561', i18nPrefix: 'battlesim4561' });
let ROSTER = [], COMPANION_RULES = {};
export const loadRoster = createRosterLoader(definition.id, 'ROSTER', rows => {
  COMPANION_RULES = rows.find(row => row.companionRules)?.companionRules ?? {};
  ROSTER = rows.map(({ companionRules, ...profile }) => profile);
});
export const readRoster = () => ({ ROSTER, COMPANION_RULES });
