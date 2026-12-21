import { createDesertOfFirePanel } from '../../engines/desert-of-fire/panel.js';
import { definition } from './definition.js';
const { init, render, setVisible } = createDesertOfFirePanel(definition);
export { init, render, setVisible };
export { init as initSim114, render as renderSim114, setVisible as setSim114Visible };
