import * as edition from './definition.js';
import {createCardCombat} from '../../engines/code-cards/combat.js';

export {createCharacter} from '../../engines/code-cards/combat.js';
export const {lookupCode, startFight, applyCode} = createCardCombat(edition);
