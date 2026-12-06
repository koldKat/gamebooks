import { createFearPanel } from '../../engines/appointment-with-fear/panel.js';
import { definition, FEAR_RULES, loadRoster } from './definition.js';

export const { init, render, setVisible, loadData } = createFearPanel(definition, { FEAR_RULES, loadRoster });
export { init as initSim4196, render as renderSim4196, setVisible as setSim4196Visible };
