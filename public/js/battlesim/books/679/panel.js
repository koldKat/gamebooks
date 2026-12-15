import { createRisingPanel } from '../../engines/fabled-lands/rising-sun-panel.js';
import { RISING_FIGHTS, RISING_SEA_CHECKS, startRisingFight, risingRound, fleeRisingFight, risingSeaCheck }
  from '../../engines/fabled-lands/rising-sun.js';

const panel = createRisingPanel(679, RISING_FIGHTS, RISING_SEA_CHECKS, {
  startRisingFight, risingRound, fleeRisingFight, risingSeaCheck,
});
export function initSim679() { panel.init(); }
export function renderSim679() { panel.render(); }
export function setSim679Visible(visible) { panel.setVisible(visible); }

export { initSim679 as init, renderSim679 as render, setSim679Visible as setVisible };
