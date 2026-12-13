import { connectTerrorsPanel } from '../541/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = connectTerrorsPanel(definition);
