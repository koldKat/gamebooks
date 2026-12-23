import { mountLizardPanel } from '../../engines/laregod-house/lizard-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = mountLizardPanel(definition);
export { init as initSim4664, render as renderSim4664, setVisible as setSim4664Visible };
