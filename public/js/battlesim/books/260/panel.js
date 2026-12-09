import { definition } from './definition.js';
import { createNecromancerPanel } from './shared-panel.js';

export const { init, render, setVisible, loadData } =
  createNecromancerPanel(definition, { readLegacyState: true });

export { init as initSim260, render as renderSim260, setVisible as setSim260Visible };
