import {createTrueMagicPanel as createPanel, mountTrueMagic} from '../../engines/true-magic/panel.js';
import * as edition from './definition.js';

export const createTrueMagicPanel = options => createPanel(edition, options);
export const {init, render, setVisible} = mountTrueMagic(edition);
export {init as initSim4744, render as renderSim4744, setVisible as setSim4744Visible};
