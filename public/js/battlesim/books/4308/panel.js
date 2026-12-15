import { createRisingCombat } from '../../engines/fabled-lands/rising-sun.js';
import { createRisingPanel } from '../../engines/fabled-lands/rising-sun-panel.js';
import { definition, roster } from './definition.js';

const combat = createRisingCombat(roster.rules, () => roster.seaChecks);
const panel = createRisingPanel(definition.id, roster.fights, roster.seaChecks, combat, { combatOnly: true });

export function initSim4308() { panel.init(); }
export function renderSim4308() { panel.render(); }
export function setSim4308Visible(visible) { panel.setVisible(visible); }

export { initSim4308 as init, renderSim4308 as render, setSim4308Visible as setVisible };
