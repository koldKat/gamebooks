import { mountLizardPanel } from '../../engines/laregod-house/lizard-panel.js';
import { definition, rules } from './definition.js';

export const { init, render, setVisible } = mountLizardPanel(definition, rules);
export { init as initSim558, render as renderSim558, setVisible as setSim558Visible };
