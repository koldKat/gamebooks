import { apiFetch } from '../../run-context.js';
import { createTigerPanel } from '../../engines/way-of-the-tiger/panel.js';
import { definition, getEncounters, loadRoster } from './definition.js';

const panel = createTigerPanel({ definition, getEncounters });
export const loadData = () => loadRoster(apiFetch);
export const initSim70 = () => panel.init();
export const renderSim70 = () => panel.render();
export const setSim70Visible = value => panel.setVisible(value);
export { initSim70 as init, renderSim70 as render, setSim70Visible as setVisible };
