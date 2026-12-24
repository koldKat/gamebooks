import { createInvasionPanel } from '../../engines/viking-duel/invasion-panel.js';
import * as edition from './definition.js';

export const { init, render, setVisible } = createInvasionPanel(edition);
export { init as initSim732, render as renderSim732, setVisible as setSim732Visible };
