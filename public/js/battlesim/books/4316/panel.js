import { bindCrownPanel } from '../../engines/legendary-kingdoms/crown-app-panel.js';
import { t } from '../../../i18n.js';
import { definition, displayName } from './definition.js';

const panel = bindCrownPanel(definition, name => displayName(name, t));
export function initSim4316() { panel.init(); }
export function renderSim4316() { panel.render(); }
export function setSim4316Visible(value) { panel.setVisible(value); }

export { initSim4316 as init, renderSim4316 as render, setSim4316Visible as setVisible };
