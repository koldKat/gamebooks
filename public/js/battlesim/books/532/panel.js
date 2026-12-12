import { definition } from './definition.js';
import { tombCatalog } from '../../engines/grailquest/tomb-of-nightmares-roster.js';
import { connectTombPanel } from './shared-panel.js';

export const { init, render, setVisible } = connectTombPanel(definition, tombCatalog);
export { init as initSim532, render as renderSim532, setVisible as setSim532Visible };
