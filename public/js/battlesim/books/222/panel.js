import { createGroupBattlePanel } from '../../engines/fighting-fantasy/group-battle-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createGroupBattlePanel(definition);
export { init as initSim222, render as renderSim222, setVisible as setSim222Visible };
