import { apiFetch } from '../../../core/state.js';
import { bindAreaPanel } from '../817/panel.js';
import { definition, roster, loadRoster } from './definition.js';

export const { init, render, setVisible } = bindAreaPanel(definition, roster);
export const loadData = () => loadRoster(apiFetch);
