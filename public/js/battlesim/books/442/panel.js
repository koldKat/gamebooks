import {apiFetch} from '../../run-context.js';
import {createGreyStarPanel} from '../../engines/grey-star/panel.js';
import {definition, getRules, loadRoster} from './definition.js';

const panel = createGreyStarPanel({definition, getRules, potionHeal: definition.potionHeal});
export const loadData = () => loadRoster(apiFetch);
export const initSim442 = () => panel.init();
export const renderSim442 = () => panel.render();
export const setSim442Visible = value => panel.setVisible(value);
export {initSim442 as init, renderSim442 as render, setSim442Visible as setVisible};
