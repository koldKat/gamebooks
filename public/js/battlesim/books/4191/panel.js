import { createLizardKingPanel } from '../../engines/island-of-the-lizard-king/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createLizardKingPanel(definition);
export { init as initSim4191, render as renderSim4191, setVisible as setSim4191Visible };
