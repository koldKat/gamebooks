import { bindLostJediDawnPanel } from '../1577/panel.js';
import { apiFetch } from '../../run-context.js';
import { definition, ENCOUNTERS, RULES, loadRoster } from './definition.js';

const panel = bindLostJediDawnPanel(definition, () => ENCOUNTERS, () => RULES);
export const loadData = () => loadRoster(apiFetch);
export const init = () => panel.init();
export const render = () => panel.render();
export const setVisible = visible => panel.setVisible(visible);
