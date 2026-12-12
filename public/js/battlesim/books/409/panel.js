// Connect The Altimer's optional combat panel to the active application run.
import { definition, ENCOUNTERS, loadRoster } from './definition.js';
import { connectAltimerPanel } from '../../engines/altimer/app-panel.js';

export const { init: initSim409, render: renderSim409, setVisible: setSim409Visible, loadData } =
  connectAltimerPanel(definition, () => ENCOUNTERS, loadRoster);

export { initSim409 as init, renderSim409 as render, setSim409Visible as setVisible };
