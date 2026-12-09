import { definition } from './books/257/definition.js';
import * as legacy from './books/257/panel.js';
import { createEyeOfTheDragonPanel } from './books/257/shared-panel.js';

const shared = createEyeOfTheDragonPanel(definition, { readLegacyState: true });
let panel = legacy;

export async function loadData() {
  try {
    await shared.loadData();
    panel = shared;
  } catch (error) {
    if (error.code !== 'ROSTER_NOT_INSTALLED') throw error;
  }
}

export const initSim257 = () => panel.init();
export const renderSim257 = () => panel.render();
export const setSim257Visible = visible => panel.setVisible(visible);
export { definition, initSim257 as init, renderSim257 as render, setSim257Visible as setVisible };
