import { createArenaThreePanel } from '../../engines/arena-three/panel.js';
import { definition, ENCOUNTER_RULES } from './definition.js';

export const { init, render, setVisible } = createArenaThreePanel(definition, () => ENCOUNTER_RULES);
export { init as initSim716, render as renderSim716, setVisible as setSim716Visible };
