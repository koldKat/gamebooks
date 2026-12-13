import { connectUrowenPanel } from '../550/panel.js';
import { definition, getSource } from './definition.js';

export const { init, render, setVisible } = connectUrowenPanel(definition, getSource);
