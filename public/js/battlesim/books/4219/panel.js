import { createSpectralStalkersPanel } from '../241/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createSpectralStalkersPanel(definition);
export { init as initSim4219, render as renderSim4219, setVisible as setSim4219Visible };
