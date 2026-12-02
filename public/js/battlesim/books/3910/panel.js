import { apiFetch } from '../../run-context.js';
import { bindSonicPanel } from '../../engines/sonic/app-panel.js';
import { labels } from '../../../i18n/bg/battlesim/battlesim3910.js';
import { definition, getRoster, getPlayerDefaults, loadRoster } from './definition.js';

const panel = bindSonicPanel({ definition, getRoster, getPlayerDefaults, labels, language: 'bg' });
export const loadData = () => loadRoster(apiFetch);
export function initSim3910() { panel.init(); }
export function renderSim3910() { panel.render(); }
export function setSim3910Visible(value) { panel.setVisible(value); }
export { initSim3910 as init, renderSim3910 as render, setSim3910Visible as setVisible };
