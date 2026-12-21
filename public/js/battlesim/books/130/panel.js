import {definition} from './definition.js';
import {createGlowingMossPanel} from '../../engines/glowing-moss/panel.js';
const panel = createGlowingMossPanel(definition);
export const initSim130 = panel.init;
export const renderSim130 = panel.render;
export const setSim130Visible = panel.setVisible;
export const loadData = panel.loadData;
export {initSim130 as init, renderSim130 as render, setSim130Visible as setVisible};
