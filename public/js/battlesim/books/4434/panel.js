// Bind the Vietnamese edition to the existing shared combat panel.
import { createBarbarianGodPanel } from '../82/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createBarbarianGodPanel(definition);
