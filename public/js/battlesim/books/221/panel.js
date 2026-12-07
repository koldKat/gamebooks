import { createBeneathNightmareCastlePanel } from '../../engines/beneath-nightmare-castle/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createBeneathNightmareCastlePanel(definition);
export { init as initSim221, render as renderSim221, setVisible as setSim221Visible };
