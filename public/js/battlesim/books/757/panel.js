import {createTrueMagicPanel as createPanel, mountTrueMagic} from '../../engines/true-magic/panel.js';
import * as edition from './definition.js';

export const createTrueMagicPanel = options => createPanel(edition, options);
export const {init, render, setVisible} = mountTrueMagic(edition);
export {init as initSim757, render as renderSim757, setVisible as setSim757Visible};
