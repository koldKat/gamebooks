import { definition, DIVINE_WEAPON_NAME_RULES } from './definition.js';
import { createCretanSim } from '../../engines/cretan.js';

const _sim = createCretanSim({
  ...definition,
  bookId: definition.id,
  idPrefix: definition.stateKey,
  requiresDivineNameRules: DIVINE_WEAPON_NAME_RULES,
});

export const initSim402      = _sim.init;
export const renderSim402    = _sim.render;
export const setSim402Visible = _sim.setVisible;

export { initSim402 as init, renderSim402 as render, setSim402Visible as setVisible };
