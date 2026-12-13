import { connectInnsmouthPanel } from '../548/panel.js';
import { definition, getEncounters } from './definition.js';

export const { init, render, setVisible } = connectInnsmouthPanel(definition, getEncounters);
