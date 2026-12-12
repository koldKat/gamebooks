import { definition, ENCOUNTERS, loadRoster } from './definition.js';
import { connectCastlePanel } from '../../engines/grailquest/castle-app-panel.js';

export const { init, render, setVisible, loadData } = connectCastlePanel(definition, () => ENCOUNTERS, loadRoster);
