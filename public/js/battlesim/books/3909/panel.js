import { apiFetch } from '../../run-context.js';
import { bindDualSonicPanel } from '../../engines/sonic/dual-app-panel.js';
import { labels } from '../../../i18n/bg/battlesim/battlesim3909.js';
import { definition, getRoster, getPlayerDefaults, loadRoster } from './definition.js';

const panel = bindDualSonicPanel({ definition, getRoster, getPlayerDefaults, labels, language: 'bg' });
export const loadData = () => loadRoster(apiFetch);
export function initSim3909() { panel.init(); }
export function renderSim3909() { panel.render(); }
export function setSim3909Visible(value) { panel.setVisible(value); }
export { initSim3909 as init, renderSim3909 as render, setSim3909Visible as setVisible };
