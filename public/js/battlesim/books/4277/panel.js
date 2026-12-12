import { definition, getRoster } from './definition.js';
import { connectDenPanel } from '../../engines/grailquest/den-panel.js';

export const { init, render, setVisible } = connectDenPanel(definition, getRoster);
