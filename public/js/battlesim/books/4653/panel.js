import { mountLizardPanel } from '../../engines/laregod-house/lizard-panel.js';
import { definition, rules } from './definition.js';

export const { init, render, setVisible } = mountLizardPanel(definition, rules);
export { init as initSim4653, render as renderSim4653, setVisible as setSim4653Visible };
