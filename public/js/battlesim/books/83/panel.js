import { createPontiacPanel } from '../../engines/pontiac/panel.js';
import { definition } from './definition.js';
const { init, render, setVisible } = createPontiacPanel(definition);
export { init, render, setVisible, init as initSim83, render as renderSim83, setVisible as setSim83Visible };
