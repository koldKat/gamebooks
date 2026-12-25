import {createDragonRoadPanel as createPanel, mountDragonRoad} from '../../engines/dragon-road/panel.js';
import * as edition from './definition.js';

export const createDragonRoadPanel = options => createPanel(edition, options);
export const {init, render, setVisible} = mountDragonRoad(edition);
export {init as initSim4752, render as renderSim4752, setVisible as setSim4752Visible};
