import { createBowstringPanel } from '../../engines/tetiva/panel.js';
import { definition, tetivaEncounter } from './definition.js';

export const { init, render, setVisible } = createBowstringPanel(definition, tetivaEncounter);
export { init as initSim4740, render as renderSim4740, setVisible as setSim4740Visible };
