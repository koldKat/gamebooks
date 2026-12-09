import { definition } from './definition.js';
import { createAllansiaPanel } from './shared-panel.js';

export const { init, render, setVisible, loadData } =
  createAllansiaPanel(definition, { readLegacyState: true });

export { init as initSim263, render as renderSim263, setVisible as setSim263Visible };
