import { createSwordPanel } from '../../engines/sword-masters/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createSwordPanel(definition);
export { init as initSim4728, render as renderSim4728, setVisible as setSim4728Visible };
