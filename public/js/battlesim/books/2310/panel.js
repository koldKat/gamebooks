import { currentBookId, currentPlaythrough, saveState, apiFetch, isReadOnlySimulator } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from '../../../core/util.js';
import { t } from '../../../i18n.js';
import { createCombatHeroesPanel } from '../../engines/combat-heroes/panel.js';
import { definition, getRules, getOpponentRules, loadRoster } from './definition.js';

const panel = createCombatHeroesPanel(() => ({
  bookId: currentBookId, run: currentPlaythrough(), readOnly: isReadOnlySimulator(), saveState,
  getPlayBtnRow, showAlert, showConfirm, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS, t,
}), { definition, getRules, getOpponentRules });

export const loadData = () => loadRoster(apiFetch);
export const initSim2310 = panel.init;
export const renderSim2310 = panel.render;
export const setSim2310Visible = panel.setVisible;
export { initSim2310 as init, renderSim2310 as render, setSim2310Visible as setVisible };
