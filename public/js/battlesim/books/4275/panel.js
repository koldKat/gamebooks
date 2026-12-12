import { definition, ENCOUNTERS, loadRoster } from './definition.js';
import { connectAltimerPanel } from '../../engines/altimer/app-panel.js';

export const { init, render, setVisible, loadData } = connectAltimerPanel(definition, () => ENCOUNTERS, loadRoster);
