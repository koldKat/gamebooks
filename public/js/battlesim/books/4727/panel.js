import { createSwordPanel } from '../../engines/sword-masters/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createSwordPanel(definition);
export { init as initSim4727, render as renderSim4727, setVisible as setSim4727Visible };
