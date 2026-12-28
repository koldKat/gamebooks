import * as edition from './definition.js';
import { createMountainOfDeathPanel as createEditionPanel } from '../../engines/mountain-of-death/panel.js';

export const createMountainOfDeathPanel = dependencies => createEditionPanel(edition, 'en', dependencies);
const panel = createMountainOfDeathPanel();
export function initSim4842() {panel.init();}
export function renderSim4842() {panel.render();}
export function setSim4842Visible(visible) {panel.setVisible(visible);}
export { initSim4842 as init, renderSim4842 as render, setSim4842Visible as setVisible };
