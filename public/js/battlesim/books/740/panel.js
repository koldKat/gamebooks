import { createSwordPanel } from '../../engines/sword-masters/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createSwordPanel(definition);
export { init as initSim740, render as renderSim740, setVisible as setSim740Visible };
