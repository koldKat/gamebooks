import { apiFetch } from '../../../core/state.js';
import { bindQuailPromoPanel } from '../810/panel.js';
import { definition, roster, loadRoster } from './definition.js';

export const { init, render, setVisible } = bindQuailPromoPanel(definition, roster);
export const loadData = () => loadRoster(apiFetch);
