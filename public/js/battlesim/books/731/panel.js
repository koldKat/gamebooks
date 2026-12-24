import { createFinalDuelPanel } from '../../engines/viking-duel/final-panel.js';
import * as edition from './definition.js';

export const { init, render, setVisible } = createFinalDuelPanel(edition);
export { init as initSim731, render as renderSim731, setVisible as setSim731Visible };
