import { createGroupBattlePanel } from '../../engines/fighting-fantasy/group-battle-panel.js';
import { definition } from './definition.js';

export const { init, render, setVisible } = createGroupBattlePanel(definition);
export { init as initSim4204, render as renderSim4204, setVisible as setSim4204Visible };
