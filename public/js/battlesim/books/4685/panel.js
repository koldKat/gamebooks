import { createTasteOfBloodPanel } from '../696/panel.js';
import { definition, CREATURE_ATTRIBUTES } from './definition.js';
export const { init, render, setVisible } = createTasteOfBloodPanel(definition, () => CREATURE_ATTRIBUTES);
export { init as initSim4685, render as renderSim4685, setVisible as setSim4685Visible };
