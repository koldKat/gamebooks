import { createMasterOfChaosPanel } from '../237/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createMasterOfChaosPanel(definition);
export { init as initSim4215, render as renderSim4215, setVisible as setSim4215Visible };
