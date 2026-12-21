import { createCastleGoblinsPanel } from '../../engines/castle-goblins/panel.js';
import { definition } from './definition.js';
const { init, render, setVisible } = createCastleGoblinsPanel(definition);
export { init, render, setVisible, init as initSim92, render as renderSim92, setVisible as setSim92Visible };
