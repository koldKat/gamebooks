import {definition, ENCOUNTERS} from './definition.js';
import {createDoubleAgentPanel as createSharedPanel} from '../../engines/lucas-grey/panel.js';
import {currentBookId, currentPlaythrough, saveState} from '../../run-context.js';
import {getPlayBtnRow} from '../../../play/charsheet.js';
import {showAlert, showConfirm} from '../../../ui-helpers/confirm.js';
import {registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS} from '../../../core/util.js';
import {t} from '../../../i18n.js';

export function createDoubleAgentPanel(dependencies) {
  return createSharedPanel({...dependencies, definition, encounters: ENCOUNTERS});
}

const panel = createDoubleAgentPanel({document, t, getRun: currentPlaythrough, getBookId: () => currentBookId, saveState, showAlert, showConfirm, getButtonRow: getPlayBtnRow,
  registerShortcut({button, overlay, open, close}) {
    button.innerHTML = shortcutLabel(t('battlesim.title'));
    registerPanelShortcut('KeyS', {getButton: () => button, getOverlay: () => overlay, otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close});
  }});
export function initSim2675() {panel.init();}
export function renderSim2675() {panel.render();}
export function setSim2675Visible(visible) {panel.setVisible(visible);}
export { initSim2675 as init, renderSim2675 as render, setSim2675Visible as setVisible };
