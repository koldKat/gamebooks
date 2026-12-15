import { currentBookId, currentPlaythrough, saveState } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from '../../../core/util.js';
import { t } from '../../../i18n.js';
import { createCrownPanel } from './crown-panel.js';

export function bindCrownPanel(definition, displayName) {
  let panel;
  return {
    init() {
      panel ||= createCrownPanel({
        document, t, getRun: currentPlaythrough, getBookId: () => currentBookId,
        saveState, showAlert, showConfirm, getButtonRow: getPlayBtnRow,
        registerShortcut({button, overlay, open, close}) {
          button.innerHTML = shortcutLabel(t('battlesim.title'));
          registerPanelShortcut('KeyS', {
            getButton: () => button, getOverlay: () => overlay,
            otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close,
          });
        },
      }, definition, displayName);
      panel.init();
    },
    render() { panel?.render(); },
    setVisible(value) { panel?.setVisible(value); },
  };
}
