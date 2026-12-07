import { createDeadOfNightPanel } from '../236/panel.js';
import { definition, rosterRules } from './definition.js';

export const { init, render, setVisible } = createDeadOfNightPanel(definition, rosterRules);
export { init as initSim4214, render as renderSim4214, setVisible as setSim4214Visible };
