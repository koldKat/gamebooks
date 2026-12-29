import * as edition from './definition.js';
import { createCodePanel } from '../../engines/code-cards/panel.js';

export const createShadowsPanel = dependencies => createCodePanel(edition, 'en', dependencies);
const panel = createShadowsPanel();
export function initSim2747() {panel.init();}
export function renderSim2747() {panel.render();}
export function setSim2747Visible(value) {panel.setVisible(value);}
export { initSim2747 as init, renderSim2747 as render, setSim2747Visible as setVisible };
