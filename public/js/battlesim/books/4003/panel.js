import { bindSheHulkPanel } from '../602/panel.js';
import { apiFetch } from '../../run-context.js';
import { definition, encounters, customRules, loadRoster } from './definition.js';

const panel = bindSheHulkPanel(definition, encounters, customRules, { power: 2, charm: 2, concentration: 3 });
export const loadData = () => loadRoster(apiFetch);
export const { init, render, setVisible } = panel;
