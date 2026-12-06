import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showConfirm } from '../../../ui-helpers/confirm.js';
import { ALL_PANEL_OVERLAY_IDS, registerPanelShortcut, shortcutLabel } from '../../../core/util.js';
import { t } from '../../../i18n.js';
import { apiFetch, currentBookId, currentPlaythrough, isReadOnlySimulator, saveState } from '../../run-context.js';
import { createCityCombatPanel } from './panel.js';

export function createCityBookPanel(definition) {
  return createCityCombatPanel({
    definition, document, t, getRun: currentPlaythrough, getBookId: () => currentBookId,
    saveState, getButtonRow: getPlayBtnRow, apiFetch, isReadOnly: isReadOnlySimulator, showConfirm,
    registerShortcut({button, overlay, open, close}) {
      button.innerHTML = shortcutLabel(t('battlesim.title'));
      registerPanelShortcut('KeyS', {
        getButton: () => button, getOverlay: () => overlay,
        otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close,
      });
    },
  });
}
