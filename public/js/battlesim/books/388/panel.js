// Connect The Lord of Shadow Keep's encounter controls to the current application run.
import {definition, ENCOUNTERS, loadRoster} from './definition.js';
import {bindDragonPanel} from '../../engines/golden-dragon/browser.js';
import {apiFetch} from '../../run-context.js';
export const loadData = () => loadRoster(apiFetch);
const panel = bindDragonPanel(definition, () => ENCOUNTERS);
export const initSim388 = () => panel.init();
export const renderSim388 = () => panel.render();
export const setSim388Visible = value => panel.setVisible(value);
export {initSim388 as init, renderSim388 as render, setSim388Visible as setVisible};
