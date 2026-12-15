import { bindCrownPanel } from '../../engines/legendary-kingdoms/crown-app-panel.js';
import { definition } from './definition.js';

const panel = bindCrownPanel(definition);

export function initSim690() {panel.init();}
export function renderSim690() {panel.render();}
export function setSim690Visible(visible) {panel.setVisible(visible);}
export { initSim690 as init, renderSim690 as render, setSim690Visible as setVisible };
