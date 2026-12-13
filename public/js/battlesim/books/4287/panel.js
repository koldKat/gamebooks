import { connectAncientEvilPanel } from '../537/panel.js';
import { catalog, definition } from './definition.js';

export const { init, render, setVisible } = connectAncientEvilPanel(definition, catalog);
