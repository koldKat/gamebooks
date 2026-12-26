import { apiFetch } from '../../../core/state.js';
import { bindDawnPanel } from '../809/panel.js';
import { definition, roster, loadRoster } from './definition.js';

export const { init, render, setVisible } = bindDawnPanel(definition, roster);
export const loadData = () => loadRoster(apiFetch);
