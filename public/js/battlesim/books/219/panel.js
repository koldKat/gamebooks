import { createMasksOfMayhemPanel } from '../../engines/masks-of-mayhem/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createMasksOfMayhemPanel(definition);
export { init as initSim219, render as renderSim219, setVisible as setSim219Visible };
