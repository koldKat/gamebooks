import { createChasmsPanel } from '../226/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createChasmsPanel(definition);
export { init as initSim4205, render as renderSim4205, setVisible as setSim4205Visible };
