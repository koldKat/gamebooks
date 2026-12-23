import { createLizardRules } from '../../engines/laregod-house/lizard.js';

export const definition = Object.freeze({id:4653, title:'The House of the Lizard', family:'laregod-house', stateKey:'sim4653', i18nPrefix:'battlesim4653', language:'en'});
export const rules = createLizardRules(definition.id);
export const loadRoster = rules.loadRoster;
