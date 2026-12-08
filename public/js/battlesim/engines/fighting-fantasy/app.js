import { currentBookId, currentPlaythrough, saveState, apiFetch } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from '../../../core/util.js';
import { t } from '../../../i18n.js';
import { createFantasyPanel } from './panel.js';
import { createFantasyState } from './state.js';

export function createFantasyApp({ definition, getRoster, getSettings, loadRoster, normalizeSavedState }) {
  const getBookId = () => currentBookId;
  const state = createFantasyState(definition, () => ({
    getRun: currentPlaythrough, getBookId, saveState,
  }), normalizeSavedState);
  const panel = createFantasyPanel({
    document, definition, state, getRoster, getSettings, t,
    getRun: currentPlaythrough, getBookId, getButtonRow: getPlayBtnRow, showAlert, showConfirm,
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
  return { ...panel, loadData: () => loadRoster(apiFetch) };
}
