import { createHouseOfHellPanel } from '../../engines/house-of-hell/panel.js';
import { definition, readRoster } from './definition.js';

export const { init, render, setVisible } = createHouseOfHellPanel(definition, readRoster);
export { init as initSim206, render as renderSim206, setVisible as setSim206Visible };
