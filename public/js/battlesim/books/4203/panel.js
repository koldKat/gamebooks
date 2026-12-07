import { createGroupBattlePanel } from '../../engines/fighting-fantasy/group-battle-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createGroupBattlePanel(definition);
export { init as initSim4203, render as renderSim4203, setVisible as setSim4203Visible };
