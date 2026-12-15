import { createSerpentPanel } from '../../engines/fabled-lands/serpent-domain-panel.js';
import { definition } from './definition.js';

const panel = createSerpentPanel(definition.id);

export function initSim680() { panel.init(); }
export function renderSim680() { panel.render(); }
export function setSim680Visible(visible) { panel.setVisible(visible); }

export { initSim680 as init, renderSim680 as render, setSim680Visible as setVisible };
