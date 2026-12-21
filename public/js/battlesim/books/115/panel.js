import { createDevilsEyePanel } from '../../engines/devils-eye/panel.js';
import { definition } from './definition.js';
const { init, render, setVisible, loadData } = createDevilsEyePanel(definition);
export { init, render, setVisible, loadData };
export { init as initSim115, render as renderSim115, setVisible as setSim115Visible };
