import { createBowstringPanel } from '../../engines/tetiva/panel.js';
import { definition, tetivaEncounter } from './definition.js';

export const { init, render, setVisible } = createBowstringPanel(definition, tetivaEncounter);
export { init as initSim753, render as renderSim753, setVisible as setSim753Visible };
