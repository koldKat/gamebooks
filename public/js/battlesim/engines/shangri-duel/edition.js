import { createShangriPanel } from './panel.js';
import { currentBookId, currentPlaythrough, saveState, apiFetch } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from '../../../core/util.js';
import { t } from '../../../i18n.js';

export function createShangriEdition(definition, getRoster, loadRoster) {
  const panel = createShangriPanel({document, definition, t, getRoster, getRun: currentPlaythrough,
    getBookId: () => currentBookId, saveState, getButtonRow: getPlayBtnRow, showAlert, showConfirm,
    registerShortcut({button, overlay, open, close}) {
      button.innerHTML = shortcutLabel(t('battlesim.title'));
      registerPanelShortcut('KeyS', {getButton: () => button, getOverlay: () => overlay,
        otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close});
    }});
  return {...panel, loadData: () => loadRoster(apiFetch)};
}
