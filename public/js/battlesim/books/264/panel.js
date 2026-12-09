import { definition } from './definition.js';
import { createCrystalOfStormsPanel } from './shared-panel.js';

export const { init, render, setVisible, loadData } =
  createCrystalOfStormsPanel(definition, { readLegacyState: true });

export { init as initSim264, render as renderSim264, setVisible as setSim264Visible };
