import { createZombiesBookPanel } from '../../engines/blood-of-the-zombies/book-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createZombiesBookPanel(definition);
export { init as initSim161, render as renderSim161, setVisible as setSim161Visible };
