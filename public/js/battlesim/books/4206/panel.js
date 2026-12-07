import { createBattlebladePanel } from '../227/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createBattlebladePanel(definition);
export { init as initSim4206, render as renderSim4206, setVisible as setSim4206Visible };
