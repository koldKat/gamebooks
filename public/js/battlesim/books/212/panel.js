import { createSeasOfBloodPanel } from '../../engines/seas-of-blood/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createSeasOfBloodPanel(definition);
export { init as initSim212, render as renderSim212, setVisible as setSim212Visible };
