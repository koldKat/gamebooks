import { bindValleyPanel } from '../../engines/legendary-kingdoms/valley-app-panel.js';
import { definition } from './definition.js';

const panel = bindValleyPanel(definition);
export function initSim689() { panel.init(); }
export function renderSim689() { panel.render(); }
export function setSim689Visible(value) { panel.setVisible(value); }

export { initSim689 as init, renderSim689 as render, setSim689Visible as setVisible };
