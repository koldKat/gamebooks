import { createMasksOfMayhemPanel } from '../../engines/masks-of-mayhem/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createMasksOfMayhemPanel(definition);
export { init as initSim4198, render as renderSim4198, setVisible as setSim4198Visible };
