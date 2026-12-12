import { catalog, definition } from './definition.js';
import { connectVoyagePanel } from '../../engines/grailquest/voyage-panel.js';

export const { init, render, setVisible } = connectVoyagePanel(definition, catalog);
export { init as initSim529, render as renderSim529, setVisible as setSim529Visible };
