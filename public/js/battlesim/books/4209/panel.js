import { createDaggersOfDarknessPanel } from '../231/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createDaggersOfDarknessPanel(definition);
export { init as initSim4209, render as renderSim4209, setVisible as setSim4209Visible };
