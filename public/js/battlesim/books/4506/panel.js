import { definition } from './definition.js';
import { createCurseSwordPanel } from '../../engines/curse-sword/panel.js';
const panel = createCurseSwordPanel(definition);
export const initSim4506 = panel.init;
export const renderSim4506 = panel.render;
export const setSim4506Visible = panel.setVisible;
export { initSim4506 as init, renderSim4506 as render, setSim4506Visible as setVisible };
