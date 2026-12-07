import { createBeneathNightmareCastlePanel } from '../../engines/beneath-nightmare-castle/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createBeneathNightmareCastlePanel(definition);
export { init as initSim4200, render as renderSim4200, setVisible as setSim4200Visible };
