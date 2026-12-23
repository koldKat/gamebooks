import { mountSpaceScoutPanel } from '../../engines/space-scout/app-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = mountSpaceScoutPanel(definition);
export { init as initSim648, render as renderSim648, setVisible as setSim648Visible };
