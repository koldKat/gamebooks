import { bindValleyPanel } from '../../engines/legendary-kingdoms/valley-app-panel.js';
import { definition, edition } from './definition.js';

const panel = bindValleyPanel(definition, edition);
export function initSim4315() { panel.init(); }
export function renderSim4315() { panel.render(); }
export function setSim4315Visible(value) { panel.setVisible(value); }

export { initSim4315 as init, renderSim4315 as render, setSim4315Visible as setVisible };
