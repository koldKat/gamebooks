import { definition } from './definition.js';
import { KINGDOM_ENCOUNTERS } from '../../engines/grailquest/kingdom-of-horror-roster.js';
import { connectKingdomPanel } from './shared-panel.js';

export const { init, render, setVisible } = connectKingdomPanel(definition, () => KINGDOM_ENCOUNTERS);
export { init as initSim530, render as renderSim530, setVisible as setSim530Visible };
