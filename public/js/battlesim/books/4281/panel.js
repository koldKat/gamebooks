import { catalog, definition } from './definition.js';
import { connectRealmPanel } from '../531/shared-panel.js';

export const { init, render, setVisible } = connectRealmPanel(definition, catalog);
