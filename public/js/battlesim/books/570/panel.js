import { mountPolicePanel } from '../../engines/virtual-police/app-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = mountPolicePanel(definition);
export { init as initSim570, render as renderSim570, setVisible as setSim570Visible };
