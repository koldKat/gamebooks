import { definition } from './definition.js';
import { createCurseSwordPanel } from '../../engines/curse-sword/panel.js';
const panel = createCurseSwordPanel(definition);
export const initSim122 = panel.init;
export const renderSim122 = panel.render;
export const setSim122Visible = panel.setVisible;
export { initSim122 as init, renderSim122 as render, setSim122Visible as setVisible };
