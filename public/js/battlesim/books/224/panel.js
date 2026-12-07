import { createGroupBattlePanel } from '../../engines/fighting-fantasy/group-battle-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createGroupBattlePanel(definition);
export { init as initSim224, render as renderSim224, setVisible as setSim224Visible };
