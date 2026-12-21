import {apiFetch, currentBookId, currentPlaythrough, isReadOnlySimulator, saveState} from '../../run-context.js';
import {createValsorthPanel} from '../../engines/valsorth/panel.js';
import {getPlayBtnRow} from '../../../play/charsheet.js';
import {showAlert} from '../../../ui-helpers/confirm.js';
import {registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS} from '../../../core/util.js';
import {t} from '../../../i18n.js';
import {definition, encounters, loadRoster} from './definition.js';

export const loadData = () => loadRoster(apiFetch);
export const {init, render, setVisible} = createValsorthPanel(() => ({bookId: currentBookId, run: currentPlaythrough(),
  isReadOnly: isReadOnlySimulator, saveState, getPlayBtnRow, showAlert, registerPanelShortcut, shortcutLabel,
  ALL_PANEL_OVERLAY_IDS, t}), definition, encounters);
