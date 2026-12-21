import { createDevilsEyePanel } from '../../engines/devils-eye/panel.js';
import { definition } from './definition.js';
const { init, render, setVisible, loadData } = createDevilsEyePanel(definition);
export { init, render, setVisible, loadData };
export { init as initSim4509, render as renderSim4509, setVisible as setSim4509Visible };
