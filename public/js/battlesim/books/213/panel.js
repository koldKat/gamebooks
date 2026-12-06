import { createFearPanel } from '../../engines/appointment-with-fear/panel.js';
import { definition, FEAR_RULES, loadRoster } from './definition.js';

export const { init, render, setVisible, loadData } = createFearPanel(definition, { FEAR_RULES, loadRoster });
export { init as initSim213, render as renderSim213, setVisible as setSim213Visible };
