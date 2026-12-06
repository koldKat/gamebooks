import { createScorpionSwampPanel } from '../../engines/scorpion-swamp/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createScorpionSwampPanel(definition);
export { init as initSim204, render as renderSim204, setVisible as setSim204Visible };
