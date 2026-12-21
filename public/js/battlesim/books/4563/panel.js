import { createPhantomWindPanel } from '../413/panel.js';
import { definition, readEncounters, loadRoster } from './definition.js';

export const { init, render, setVisible, loadData } = createPhantomWindPanel(definition, readEncounters, loadRoster);
