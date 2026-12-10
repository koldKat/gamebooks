import {createMagnakaiPanel} from './magnakai-panel.js';
import {currentBookId, currentPlaythrough, saveState, apiFetch} from '../../run-context.js';
import {getPlayBtnRow} from '../../../play/charsheet.js';
import {showAlert, showConfirm} from '../../../ui-helpers/confirm.js';
import {registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS} from '../../../core/util.js';
import {t} from '../../../i18n.js';

export function bindMagnakaiPanel(catalog) {
  return createMagnakaiPanel(catalog, {
    document, t, getRun: currentPlaythrough, getBookId: () => currentBookId, saveState,
    showAlert, showConfirm, fetcher: apiFetch, getButtonRow: getPlayBtnRow,
    registerShortcut({button, overlay, open, close}) {
      button.innerHTML = shortcutLabel(t('battlesim.title'));
      registerPanelShortcut('KeyS', {
        getButton: () => button,
        getOverlay: () => overlay,
        otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id),
        open, close,
      });
    },
  });
}
