import { currentBookId, currentPlaythrough, saveState } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { ALL_PANEL_OVERLAY_IDS, registerPanelShortcut, shortcutLabel } from '../../../core/util.js';
import { t } from '../../../i18n.js';
import { createDragonPanel } from './panel.js';

export function bindDragonPanel(definition, getRoster) {
  return createDragonPanel({
    document, definition, t, getRoster, getRun: currentPlaythrough,
    getBookId: () => currentBookId, saveState, getButtonRow: getPlayBtnRow,
    showAlert, showConfirm,
    registerShortcut({ button, overlay, open, close }) {
      button.innerHTML = shortcutLabel(t('battlesim.title'));
      registerPanelShortcut('KeyS', {
        getButton: () => button,
        getOverlay: () => overlay,
        otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id),
        open,
        close,
      });
    },
  });
}
