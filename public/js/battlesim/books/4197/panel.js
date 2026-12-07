import { createRebelPlanetPanel } from '../../engines/rebel-planet/panel.js';
import { definition, config } from './definition.js';

export const { init, render, setVisible, loadData } = createRebelPlanetPanel(definition, config);
export { init as initSim4197, render as renderSim4197, setVisible as setSim4197Visible };
