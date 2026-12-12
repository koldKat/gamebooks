import { catalog, definition } from './definition.js';
import { connectVoyagePanel } from '../../engines/grailquest/voyage-panel.js';

export const { init, render, setVisible } = connectVoyagePanel(definition, catalog);
