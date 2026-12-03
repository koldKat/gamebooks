import { bindDeadpoolPanel } from '../601/panel.js';
import { apiFetch } from '../../run-context.js';
import { definition, encounters, loadRoster } from './definition.js';

const panel = bindDeadpoolPanel(definition, encounters);
export const loadData = () => loadRoster(apiFetch);
export const { init, render, setVisible } = panel;
