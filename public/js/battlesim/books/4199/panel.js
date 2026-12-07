import { createCreatureOfHavocPanel } from '../../engines/creature-of-havoc/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createCreatureOfHavocPanel(definition);
export { init as initSim4199, render as renderSim4199, setVisible as setSim4199Visible };
