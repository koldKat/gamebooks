import * as edition from './definition.js';
import { createCodePanel } from '../../engines/code-cards/panel.js';

export const createShadowsPanel = dependencies => createCodePanel(edition, 'bg', dependencies);
const panel = createShadowsPanel();
export function initSim903() {panel.init();}
export function renderSim903() {panel.render();}
export function setSim903Visible(value) {panel.setVisible(value);}
export { initSim903 as init, renderSim903 as render, setSim903Visible as setVisible };
