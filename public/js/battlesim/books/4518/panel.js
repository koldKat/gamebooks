import {definition} from './definition.js';
import {createGlowingMossPanel} from '../../engines/glowing-moss/panel.js';
const panel = createGlowingMossPanel(definition);
export const initSim4518 = panel.init;
export const renderSim4518 = panel.render;
export const setSim4518Visible = panel.setVisible;
export const loadData = panel.loadData;
export {initSim4518 as init, renderSim4518 as render, setSim4518Visible as setVisible};
