import { createArmiesOfDeathPanel } from '../232/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createArmiesOfDeathPanel(definition);
export { init as initSim4210, render as renderSim4210, setVisible as setSim4210Visible };
