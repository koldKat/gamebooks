import { mountOrcPowerPanel } from '../../engines/orc-power/app-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = mountOrcPowerPanel(definition);
export { init as initSim4674, render as renderSim4674, setVisible as setSim4674Visible };
