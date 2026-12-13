import { connectBlackwoodPanel } from '../551/panel.js';
import { definition, encounters } from './definition.js';

export const { init, render, setVisible } = connectBlackwoodPanel(definition, encounters);
