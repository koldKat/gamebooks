import { createPortalOfEvilPanel } from '../233/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createPortalOfEvilPanel(definition);
export { init as initSim4211, render as renderSim4211, setVisible as setSim4211Visible };
