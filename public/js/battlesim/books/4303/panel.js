import { currentBookId, currentPlaythrough, saveState } from "../../run-context.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { showAlert, showConfirm } from "../../../ui-helpers/confirm.js";
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { createFabledPanel } from "../../engines/fabled-lands/panel.js";

import { createFabledSeaCheck } from '../../engines/fabled-lands/navigation.js';
import { definition, roster } from './definition.js';

const panel = createFabledPanel({ document, t, getRun: currentPlaythrough,
  getBookId: () => currentBookId, saveState, showAlert, showConfirm, getButtonRow: getPlayBtnRow,
  bookId: definition.id, fights: roster.fights, seaChecks: roster.seaChecks,
  seaCheck: createFabledSeaCheck(roster.seaChecks, roster.rules), warTornNotes: roster.rules,
  combatOnly: true,
  registerShortcut({ button, overlay, open, close }) {
    button.innerHTML = shortcutLabel(t('battlesim.title'));
    registerPanelShortcut('KeyS', { getButton: () => button, getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close });
  },
});

export function initSim4303() { panel.init(); }
export function renderSim4303() { panel.render(); }
export function setSim4303Visible(visible) { panel.setVisible(visible); }

export { initSim4303 as init, renderSim4303 as render, setSim4303Visible as setVisible };
