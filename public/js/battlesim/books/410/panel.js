// Connect New Gaia's optional combat panel to the active application run.
import { definition, ENCOUNTERS, loadRoster } from './definition.js';
import { connectAltimerPanel } from '../../engines/altimer/app-panel.js';

export const { init: initSim410, render: renderSim410, setVisible: setSim410Visible, loadData } =
  connectAltimerPanel(definition, () => ENCOUNTERS, loadRoster);

export { initSim410 as init, renderSim410 as render, setSim410Visible as setVisible };
