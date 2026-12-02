import { apiFetch } from '../../run-context.js';
import { bindDualSonicPanel } from '../../engines/sonic/dual-app-panel.js';
import { definition, getRoster, getPlayerDefaults, loadRoster } from './definition.js';

const panel = bindDualSonicPanel({ definition, getRoster, getPlayerDefaults });
export const loadData = () => loadRoster(apiFetch);
export function initSim1449() { panel.init(); }
export function renderSim1449() { panel.render(); }
export function setSim1449Visible(value) { panel.setVisible(value); }
export { initSim1449 as init, renderSim1449 as render, setSim1449Visible as setVisible };
