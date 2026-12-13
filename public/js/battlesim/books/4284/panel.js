import { connectFireWolfPanel } from '../534/panel.js';
import { catalog, definition } from './definition.js';

export const { init, render, setVisible } = connectFireWolfPanel(definition, catalog);
