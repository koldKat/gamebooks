import { currentBookId, currentPlaythrough, saveState, apiFetch } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from '../../../core/util.js';
import { t } from '../../../i18n.js';
import { createDualSonicPanel } from './dual-panel.js';

export function bindDualSonicPanel({ definition, getRoster, getPlayerDefaults, labels, language }) {
  return createDualSonicPanel({ document, definition, getRoster, getPlayerDefaults, labels, language, t,
    getRun: currentPlaythrough, getBookId: () => currentBookId, saveState, getButtonRow: getPlayBtnRow, showAlert, showConfirm,
    registerShortcut({ button, overlay, open, close }) {
      button.innerHTML = shortcutLabel(t('battlesim.title'));
      registerPanelShortcut('KeyS', { getButton: () => button, getOverlay: () => overlay,
        otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close });
    },
  });
}
