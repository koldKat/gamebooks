import { connectKingsportPanel } from '../557/panel.js';
import { definition, getEncounters } from './definition.js';

export const { init, render, setVisible } = connectKingsportPanel(definition, getEncounters);
