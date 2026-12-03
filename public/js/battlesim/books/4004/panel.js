import { bindMoonKnightPanel } from '../603/panel.js';
import { apiFetch } from '../../run-context.js';
import { definition, encounters, customRules, loadRoster } from './definition.js';

const panel = bindMoonKnightPanel(definition, encounters, customRules);
export const loadData = () => loadRoster(apiFetch);
export const { init, render, setVisible } = panel;
