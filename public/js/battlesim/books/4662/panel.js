import { mountPolicePanel } from '../../engines/virtual-police/app-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = mountPolicePanel(definition);
export { init as initSim4662, render as renderSim4662, setVisible as setSim4662Visible };
