import { createCreatureOfHavocPanel } from '../../engines/creature-of-havoc/panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createCreatureOfHavocPanel(definition);
export { init as initSim220, render as renderSim220, setVisible as setSim220Visible };
