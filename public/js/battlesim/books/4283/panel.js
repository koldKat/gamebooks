import { connectLegionPanel } from '../533/panel.js';
import { catalog, definition } from './definition.js';

export const { init, render, setVisible } = connectLegionPanel(definition, catalog);
