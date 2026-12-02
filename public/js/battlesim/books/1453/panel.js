import { apiFetch } from '../../run-context.js';
import { bindSonicPanel } from '../../engines/sonic/app-panel.js';
import { definition, getRoster, getPlayerDefaults, loadRoster } from './definition.js';

const panel = bindSonicPanel({ definition, getRoster, getPlayerDefaults });
export const loadData = () => loadRoster(apiFetch);
export function initSim1453() { panel.init(); }
export function renderSim1453() { panel.render(); }
export function setSim1453Visible(value) { panel.setVisible(value); }
export { initSim1453 as init, renderSim1453 as render, setSim1453Visible as setVisible };
