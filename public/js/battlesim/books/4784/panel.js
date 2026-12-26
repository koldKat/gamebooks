import { apiFetch } from '../../../core/state.js';
import { bindForestPanel } from '../812/panel.js';
import { definition, roster, loadRoster } from './definition.js';

export const { init, render, setVisible } = bindForestPanel(definition, roster);
export const loadData = () => loadRoster(apiFetch);
