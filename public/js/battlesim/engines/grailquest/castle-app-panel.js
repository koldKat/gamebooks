import { createCastlePanel } from './castle-panel.js';
import { apiFetch, currentBookId, currentPlaythrough, isReadOnlySimulator, saveState } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { ALL_PANEL_OVERLAY_IDS, registerPanelShortcut, shortcutLabel } from '../../../core/util.js';
import { t } from '../../../i18n.js';

export function connectCastlePanel(definition, getRoster, loadRoster) {
  let panel;
  return {
    loadData: () => loadRoster(apiFetch),
    init() {
      if (panel) return;
      panel = createCastlePanel({
        document, definition, t, getRoster, getRun: currentPlaythrough, isReadOnly: isReadOnlySimulator,
        getBookId: () => currentBookId,
        saveState, getButtonRow: getPlayBtnRow, showAlert, showConfirm,
        registerShortcut({ button, overlay, open, close }) {
          button.innerHTML = shortcutLabel(t('battlesim.title'));
          registerPanelShortcut('KeyS', {
            getButton: () => button, getOverlay: () => overlay,
            otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close,
          });
        },
      });
      panel.init();
    },
    render: () => panel?.render(),
    setVisible: value => panel?.setVisible(value),
    open: () => panel?.open(),
    close: () => panel?.close(),
    getOverlay: () => panel?.getOverlay(),
  };
}
