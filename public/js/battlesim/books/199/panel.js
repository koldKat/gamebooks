import { createCitadelPanel } from '../../engines/citadel-of-chaos/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createCitadelPanel(definition);
export { init as initSim199, render as renderSim199, setVisible as setSim199Visible };
