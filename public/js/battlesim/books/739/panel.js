import { createSwordPanel } from '../../engines/sword-masters/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createSwordPanel(definition);
export { init as initSim739, render as renderSim739, setVisible as setSim739Visible };
