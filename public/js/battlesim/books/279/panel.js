import { createFreewayWarriorPanel } from "../276/panel.js";
import { definition } from "./definition.js";

export const {
  init: initSim279,
  render: renderSim279,
  setVisible: setSim279Visible,
  loadData,
} = createFreewayWarriorPanel(definition);

export { initSim279 as init, renderSim279 as render, setSim279Visible as setVisible };
