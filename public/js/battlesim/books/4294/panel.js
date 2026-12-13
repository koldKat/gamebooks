import { connectArkhamPanel } from '../555/panel.js';
import { definition, getEncounters } from './definition.js';

export const { init, render, setVisible } = connectArkhamPanel(definition, getEncounters);
