import {createDragonRoadPanel as createPanel, mountDragonRoad} from '../../engines/dragon-road/panel.js';
import * as edition from './definition.js';

export const createDragonRoadPanel = options => createPanel(edition, options);
export const {init, render, setVisible} = mountDragonRoad(edition);
export {init as initSim768, render as renderSim768, setVisible as setSim768Visible};
