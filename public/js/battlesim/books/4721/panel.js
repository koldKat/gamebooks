import { createFinalDuelPanel } from '../../engines/viking-duel/final-panel.js';
import * as edition from './definition.js';

export const { init, render, setVisible } = createFinalDuelPanel(edition);
export { init as initSim4721, render as renderSim4721, setVisible as setSim4721Visible };
