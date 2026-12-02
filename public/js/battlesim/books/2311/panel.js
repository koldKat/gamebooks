import { currentBookId, currentPlaythrough, saveState, apiFetch, isReadOnlySimulator } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from '../../../core/util.js';
import { t } from '../../../i18n.js';
import { createAerialPanel } from '../../engines/combat-heroes/aerial-panel.js';
import { definition, getRoster, loadRoster } from './definition.js';

const panel = createAerialPanel(() => ({
  bookId: currentBookId, run: currentPlaythrough(), readOnly: isReadOnlySimulator(), saveState,
  getPlayBtnRow, showAlert, showConfirm, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS, t,
}), { definition, getRoster });

export const loadData = () => loadRoster(apiFetch);
export const initSim2311 = panel.init;
export const renderSim2311 = panel.render;
export const setSim2311Visible = panel.setVisible;
export { initSim2311 as init, renderSim2311 as render, setSim2311Visible as setVisible };
