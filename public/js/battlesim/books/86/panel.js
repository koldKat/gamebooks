import { createDaemonForestPanel } from '../../engines/daemon-forest/panel.js';
import { definition } from './definition.js';
const { init, render, setVisible } = createDaemonForestPanel(definition);
export { init, render, setVisible, init as initSim86, render as renderSim86, setVisible as setSim86Visible };
