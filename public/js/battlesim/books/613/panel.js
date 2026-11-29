import {apiFetch, currentBookId, currentPlaythrough, isReadOnlySimulator, saveState} from '../../run-context.js';
import {getPlayBtnRow} from '../../../play/charsheet.js';
import {showAlert, showConfirm} from '../../../ui-helpers/confirm.js';
import {registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS} from '../../../core/util.js';
import {t} from '../../../i18n.js';
import {loadBattleSimTranslations} from '../../../i18n/battlesim.js';
import {createShadowThiefPanel} from '../../engines/shadow-thief/panel.js';
import {definition, getEncounters, loadRoster} from './definition.js';

const panel = createShadowThiefPanel({
  document, definition, t, getEncounters, getRun: currentPlaythrough, getBookId: () => currentBookId,
  isReadOnly: isReadOnlySimulator, saveState, getButtonRow: getPlayBtnRow, showAlert, showConfirm,
  registerShortcut({button, overlay, open, close}) {
    button.innerHTML = shortcutLabel(t('battlesim.title'));
    registerPanelShortcut('KeyS', {getButton: () => button, getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close});
  },
});
export const loadData = () => Promise.all([
  loadBattleSimTranslations(611), loadBattleSimTranslations(613), loadRoster(apiFetch),
]);
export const {init, render, setVisible} = panel;
