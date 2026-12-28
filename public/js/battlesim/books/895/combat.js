import { MOUNTAIN_RULES } from './definition.js';
import { exchange as exchangeRound } from '../../engines/mountain-of-death/combat.js';

export * from '../../engines/mountain-of-death/combat.js';
export const exchange = (fight, rolls) => exchangeRound(fight, rolls, MOUNTAIN_RULES);
