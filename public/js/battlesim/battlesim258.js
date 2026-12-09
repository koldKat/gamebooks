import { definition } from './books/258/definition.js';
import * as legacy from './books/258/panel.js';
import { createHowlOfTheWerewolfPanel } from './books/258/shared-panel.js';

const shared = createHowlOfTheWerewolfPanel(definition, { readLegacyState: true });
let panel = legacy;

export async function loadData() {
  try {
    await shared.loadData();
    panel = shared;
  } catch (error) {
    if (error.code !== 'ROSTER_NOT_INSTALLED') throw error;
  }
}

export const initSim258 = () => panel.init();
export const renderSim258 = () => panel.render();
export const setSim258Visible = visible => panel.setVisible(visible);
export { definition, initSim258 as init, renderSim258 as render, setSim258Visible as setVisible };
