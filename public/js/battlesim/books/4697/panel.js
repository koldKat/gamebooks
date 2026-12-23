import { definition, OPPONENTS, loadRoster } from './definition.js';
import { createShangriEdition } from '../../engines/shangri-duel/edition.js';
export const { loadData, init, render, setVisible } = createShangriEdition(definition, () => OPPONENTS, loadRoster);
export { init as initSim4697, render as renderSim4697, setVisible as setSim4697Visible };
