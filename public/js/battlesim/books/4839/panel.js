import * as edition from './definition.js';
import { createCyberneticWarsPanel as createEditionPanel } from '../../engines/cybernetic-wars/panel.js';

export const createCyberneticWarsPanel = dependencies => createEditionPanel(edition, 'en', dependencies);
const panel = createCyberneticWarsPanel();
export function initSim4839() {panel.init();}
export function renderSim4839() {panel.render();}
export function setSim4839Visible(visible) {panel.setVisible(visible);}
export { initSim4839 as init, renderSim4839 as render, setSim4839Visible as setVisible };
