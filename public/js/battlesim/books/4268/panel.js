import { definition, ENCOUNTERS, loadRoster } from './definition.js';
import { bindDragonPanel } from '../../engines/golden-dragon/browser.js';
import { apiFetch } from '../../run-context.js';

const panel = bindDragonPanel(definition, () => ENCOUNTERS);
export const { init, render, setVisible } = panel;
export const loadData = () => loadRoster(apiFetch);
