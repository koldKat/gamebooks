import { createGroupBattlePanel } from '../../engines/fighting-fantasy/group-battle-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createGroupBattlePanel(definition);
export { init as initSim223, render as renderSim223, setVisible as setSim223Visible };
