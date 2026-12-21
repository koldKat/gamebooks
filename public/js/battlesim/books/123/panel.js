import { createDevilsEyePanel } from '../../engines/devils-eye/panel.js';
import { definition } from './definition.js';
const { init, render, setVisible, loadData } = createDevilsEyePanel(definition);
export { init, render, setVisible, loadData };
export { init as initSim123, render as renderSim123, setVisible as setSim123Visible };
