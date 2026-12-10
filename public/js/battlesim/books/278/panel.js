import { createFreewayWarriorPanel } from '../276/panel.js';
import { definition } from './definition.js';

export const {
  init: initSim278,
  render: renderSim278,
  setVisible: setSim278Visible,
  loadData,
} = createFreewayWarriorPanel(definition);

export { initSim278 as init, renderSim278 as render, setSim278Visible as setVisible };
