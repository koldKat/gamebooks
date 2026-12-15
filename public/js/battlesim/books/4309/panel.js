import { createSerpentPanel } from '../../engines/fabled-lands/serpent-domain-panel.js';
import { definition } from './definition.js';

const panel = createSerpentPanel(definition.id);

export function initSim4309() { panel.init(); }
export function renderSim4309() { panel.render(); }
export function setSim4309Visible(visible) { panel.setVisible(visible); }

export { initSim4309 as init, renderSim4309 as render, setSim4309Visible as setVisible };
