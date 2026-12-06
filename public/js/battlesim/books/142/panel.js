import { createHouseOfHellPanel } from '../../engines/house-of-hell/panel.js';
import { apiFetch } from '../../run-context.js';
import { definition, loadRoster, readRoster } from './definition.js';

export const loadData = () => loadRoster(apiFetch);
export const { init, render, setVisible } = createHouseOfHellPanel(definition, readRoster);
export { init as initSim142, render as renderSim142, setVisible as setSim142Visible };
