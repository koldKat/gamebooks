import { connectDemondoomPanel } from '../536/panel.js';
import { catalog, definition } from './definition.js';

export const { init, render, setVisible } = connectDemondoomPanel(definition, catalog);
