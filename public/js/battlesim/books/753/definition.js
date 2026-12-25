import { createEncounterData } from '../../engines/tetiva/catalogue.js';
export { DAMAGE_CAP } from '../../engines/tetiva/catalogue.js';

export const definition = Object.freeze({
  "id": 753,
  "title": "Вълшебната тетива",
  "family": "tetiva",
  "stateKey": "sim753",
  "i18nPrefix": "battlesim753",
  "language": "bg"
});
const catalogue = createEncounterData(definition.id);
export const loadRoster = catalogue.loadRoster;
export const tetivaEncounter = catalogue.resolve;
export const getEncounterRules = () => catalogue.rules;
