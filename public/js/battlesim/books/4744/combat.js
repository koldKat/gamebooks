import {createMagicCombat} from '../../engines/true-magic/combat.js';
import {values} from './definition.js';

export const {startFight, advanceRitual, advanceAttackers, advanceDuel, spendSpell} = createMagicCombat(values);
