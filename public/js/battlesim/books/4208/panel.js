import { createStealerOfSoulsPanel } from '../230/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createStealerOfSoulsPanel(definition);
export { init as initSim4208, render as renderSim4208, setVisible as setSim4208Visible };
