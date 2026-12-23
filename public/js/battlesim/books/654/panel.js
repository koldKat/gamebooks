import { mountOrcPowerPanel } from '../../engines/orc-power/app-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = mountOrcPowerPanel(definition);
export { init as initSim654, render as renderSim654, setVisible as setSim654Visible };
