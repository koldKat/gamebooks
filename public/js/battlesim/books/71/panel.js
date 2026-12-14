import {connectShadowChaserPanel} from '../592/panel.js';
import {definition, encounters} from './definition.js';

export const {init, render, setVisible} = connectShadowChaserPanel(definition, encounters);
export {init as initSim71, render as renderSim71, setVisible as setSim71Visible};
