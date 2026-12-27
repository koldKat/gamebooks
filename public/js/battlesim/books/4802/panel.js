import { apiFetch } from '../../../core/state.js';
import { bindIslandPanel } from '../838/panel.js';
import { definition, roster, loadRoster } from './definition.js';

export const { init, render, setVisible } = bindIslandPanel(definition, roster);
export const loadData = () => loadRoster(apiFetch);
