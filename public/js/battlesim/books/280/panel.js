import { createFreewayWarriorPanel } from "../276/panel.js";
import { definition } from "./definition.js";

export const {
  init: initSim280,
  render: renderSim280,
  setVisible: setSim280Visible,
  loadData,
} = createFreewayWarriorPanel(definition);

export { initSim280 as init, renderSim280 as render, setSim280Visible as setVisible };
