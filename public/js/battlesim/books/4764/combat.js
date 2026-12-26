import * as edition from './definition.js';
import { createCombat } from '../../engines/samson/combat.js';

export const { validateCharacter, newCharacter, startFight, targets, damageForDifference, round } = createCombat(edition);
