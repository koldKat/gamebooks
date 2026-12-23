import { mountSixActionsPanel } from '../../engines/six-actions/app-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = mountSixActionsPanel(definition);
export { init as initSim2672, render as renderSim2672, setVisible as setSim2672Visible };
