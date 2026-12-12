import { catalog, definition } from './definition.js';
import { connectTombPanel } from '../532/shared-panel.js';

export const { init, render, setVisible } = connectTombPanel(definition, catalog);
