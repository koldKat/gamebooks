import { createScorpionSwampPanel } from '../../engines/scorpion-swamp/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createScorpionSwampPanel(definition);
export { init as initSim4192, render as renderSim4192, setVisible as setSim4192Visible };
