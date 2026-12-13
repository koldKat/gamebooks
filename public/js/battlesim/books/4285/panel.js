import { connectCryptsPanel } from '../535/panel.js';
import { catalog, definition } from './definition.js';

export const { init, render, setVisible } = connectCryptsPanel(definition, catalog);
