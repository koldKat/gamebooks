import { createEncounterData } from '../../engines/tetiva/catalogue.js';
export { DAMAGE_CAP } from '../../engines/tetiva/catalogue.js';

export const definition = Object.freeze({
  "id": 4740,
  "title": "The Magic Bowstring",
  "family": "tetiva",
  "stateKey": "sim4740",
  "i18nPrefix": "battlesim4740",
  "language": "en"
});
const catalogue = createEncounterData(definition.id);
export const loadRoster = catalogue.loadRoster;
export const tetivaEncounter = catalogue.resolve;
export const getEncounterRules = () => catalogue.rules;
