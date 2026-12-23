import { definition, OPPONENTS, loadRoster } from './definition.js';
import { createShangriEdition } from '../../engines/shangri-duel/edition.js';
export const { loadData, init, render, setVisible } = createShangriEdition(definition, () => OPPONENTS, loadRoster);
export { init as initSim705, render as renderSim705, setVisible as setSim705Visible };
