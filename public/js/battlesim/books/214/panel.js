import { createRebelPlanetPanel } from '../../engines/rebel-planet/panel.js';
import { definition, config } from './definition.js';

export const { init, render, setVisible, loadData } = createRebelPlanetPanel(definition, config);
export { init as initSim214, render as renderSim214, setVisible as setSim214Visible };
