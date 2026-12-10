// Connect this book's catalog and saved run to the shared Magnakai encounter panel.
import * as catalog from './definition.js';
import {bindMagnakaiPanel} from '../../engines/lone-wolf/magnakai-browser.js';

export {createMagnakaiPanel} from '../../engines/lone-wolf/magnakai-panel.js';
const panel = bindMagnakaiPanel(catalog);
export function initSim331(){panel.init();}
export function renderSim331(){panel.render();}
export function setSim331Visible(visible){panel.setVisible(visible);}
export {initSim331 as init,renderSim331 as render,setSim331Visible as setVisible};
