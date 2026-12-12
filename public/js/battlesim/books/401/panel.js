import { definition } from './definition.js';
// Book 401 At the Court of King Minos (Cretan Chronicles); Honour carries over.
import { createCretanSim } from "../.././engines/cretan.js";

const _sim = createCretanSim({
  ...definition,
  bookId: definition.id,
  idPrefix: definition.stateKey,
});

export const initSim401      = _sim.init;
export const renderSim401    = _sim.render;
export const setSim401Visible = _sim.setVisible;

export { initSim401 as init, renderSim401 as render, setSim401Visible as setVisible };
