import { createInvasionPanel } from '../../engines/viking-duel/invasion-panel.js';
import * as edition from './definition.js';

export const { init, render, setVisible } = createInvasionPanel(edition);
export { init as initSim4722, render as renderSim4722, setVisible as setSim4722Visible };
