import { definition } from './definition.js';
import { createStormslayerPanel } from './shared-panel.js';

export const { init, render, setVisible, loadData } = createStormslayerPanel(definition, { readLegacyState:true });
export { init as initSim259, render as renderSim259, setVisible as setSim259Visible };
