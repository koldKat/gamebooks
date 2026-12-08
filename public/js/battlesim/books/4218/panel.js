import { createShadowWarriorsPanel } from '../240/panel.js';
import { definition, SHADOW_RULES } from './definition.js';

export const { init, render, setVisible } = createShadowWarriorsPanel(definition, SHADOW_RULES);
export { init as initSim4218, render as renderSim4218, setVisible as setSim4218Visible };
