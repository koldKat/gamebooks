import { createGalleonCombat } from '../../engines/golden-galleon/combat.js';
import { PIRATES } from './definition.js';

export { ammunition, newShip, validateShip, options, advance, overrideDistances } from '../../engines/golden-galleon/combat.js';
export const { startFight, fire } = createGalleonCombat(() => PIRATES);
