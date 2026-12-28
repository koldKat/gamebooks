import * as edition from './definition.js';
import { createCyberneticWarsPanel as createEditionPanel } from '../../engines/cybernetic-wars/panel.js';

export const createCyberneticWarsPanel = dependencies => createEditionPanel(edition, 'bg', dependencies);
const panel = createCyberneticWarsPanel();
export function initSim891() {panel.init();}
export function renderSim891() {panel.render();}
export function setSim891Visible(visible) {panel.setVisible(visible);}
export { initSim891 as init, renderSim891 as render, setSim891Visible as setVisible };
