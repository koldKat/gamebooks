import { mountSixActionsPanel } from '../../engines/six-actions/app-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = mountSixActionsPanel(definition);
export { init as initSim658, render as renderSim658, setVisible as setSim658Visible };
