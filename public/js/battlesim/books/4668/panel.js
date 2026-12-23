import { mountSpaceScoutPanel } from '../../engines/space-scout/app-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = mountSpaceScoutPanel(definition);
export { init as initSim4668, render as renderSim4668, setVisible as setSim4668Visible };
