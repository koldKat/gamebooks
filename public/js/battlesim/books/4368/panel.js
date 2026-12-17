import { createOrmPanel } from '../80/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createOrmPanel(definition);
