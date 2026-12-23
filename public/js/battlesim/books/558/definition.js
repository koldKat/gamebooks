import { createLizardRules } from '../../engines/laregod-house/lizard.js';

export const definition = Object.freeze({id:558, title:'Домът на гущера', family:'laregod-house', stateKey:'sim558', i18nPrefix:'battlesim558', language:'bg'});
export const rules = createLizardRules(definition.id);
export const loadRoster = rules.loadRoster;
