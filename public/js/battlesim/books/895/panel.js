import * as edition from './definition.js';
import { createMountainOfDeathPanel as createEditionPanel } from '../../engines/mountain-of-death/panel.js';

export const createMountainOfDeathPanel = dependencies => createEditionPanel(edition, 'bg', dependencies);
const panel = createMountainOfDeathPanel();
export function initSim895() {panel.init();}
export function renderSim895() {panel.render();}
export function setSim895Visible(visible) {panel.setVisible(visible);}
export { initSim895 as init, renderSim895 as render, setSim895Visible as setVisible };
