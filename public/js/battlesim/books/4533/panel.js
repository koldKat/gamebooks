import { definition, DREAM_ENCOUNTERS } from './definition.js';
import { createLabyrinthPanel } from '../286/panel.js';

const panel = createLabyrinthPanel(definition, () => DREAM_ENCOUNTERS);
export const { init, render, setVisible } = panel;
