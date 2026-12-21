import { createDaemonForestPanel } from '../../engines/daemon-forest/panel.js';
import { definition } from './definition.js';
const { init, render, setVisible } = createDaemonForestPanel(definition);
export { init, render, setVisible };
