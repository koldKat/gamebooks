import { connectShadowsPanel } from '../539/panel.js';
import { catalog, definition } from './definition.js';

export const { init, render, setVisible } = connectShadowsPanel(definition, catalog);
