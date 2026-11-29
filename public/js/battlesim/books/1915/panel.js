// Wire the Quahnarren panel to Beyond the Morning Mountains' catalog and run.
import {definition} from './definition.js';
import {createQuahnarrenPanel} from '../../engines/quahnarren/panel.js';
import {createRosterLoader} from '../../roster-data.js';
import {apiFetch, currentBookId, currentPlaythrough, isReadOnlySimulator, saveState} from '../../run-context.js';
import {getPlayBtnRow} from '../../../play/charsheet.js';
import {showAlert, showConfirm} from '../../../ui-helpers/confirm.js';
import {registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS} from '../../../core/util.js';
import {t} from '../../../i18n.js';

let roster;
const load = createRosterLoader(definition.id, 'ENCOUNTERS', rows => { roster = rows; });
export const loadData = () => load(apiFetch);

const panel = createQuahnarrenPanel({document, definition, t, getRoster: () => roster,
  getRun: currentPlaythrough, getBookId: () => currentBookId, isReadOnly: isReadOnlySimulator,
  saveState, getButtonRow: getPlayBtnRow, showAlert, showConfirm,
  registerShortcut({button, overlay, open, close}) {
    button.innerHTML = shortcutLabel(t('battlesim.title'));
    registerPanelShortcut('KeyS', {getButton: () => button, getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close});
  },
});

export const {init, render, setVisible} = panel;
