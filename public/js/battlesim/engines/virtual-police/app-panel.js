import { currentBookId, currentPlaythrough, saveState } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from '../../../core/util.js';
import { t } from '../../../i18n.js';
import { createPolicePanel } from './panel.js';

export function mountPolicePanel(definition) {
  return createPolicePanel({ document, t, getRun: currentPlaythrough,
    getBookId: () => currentBookId, saveState, showAlert, showConfirm,
    getButtonRow: getPlayBtnRow, bookId: definition.id, language: definition.language,
    registerShortcut({ button, overlay, open, close }) {
      button.innerHTML = shortcutLabel(t('battlesim.title'));
      registerPanelShortcut('KeyS', { getButton: () => button, getOverlay: () => overlay,
        otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close });
    },
  });
}
