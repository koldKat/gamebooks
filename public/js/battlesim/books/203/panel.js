import { createLizardKingPanel } from '../../engines/island-of-the-lizard-king/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createLizardKingPanel(definition);
export { init as initSim203, render as renderSim203, setVisible as setSim203Visible };
