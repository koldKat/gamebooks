import { currentBookId, currentPlaythrough, saveState } from "../../run-context.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { showAlert, showConfirm } from "../../../ui-helpers/confirm.js";
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { createFabledPanel } from "../../engines/fabled-lands/panel.js";

import { createCitiesOfGoldSeaCheck } from '../../engines/fabled-lands/cities-of-gold.js';
import { definition, roster } from './definition.js';

const panel = createFabledPanel({ document, t, getRun: currentPlaythrough,
  getBookId: () => currentBookId, saveState, showAlert, showConfirm, getButtonRow: getPlayBtnRow,
  bookId: definition.id, fights: roster.fights, seaChecks: roster.seaChecks,
  seaCheck: createCitiesOfGoldSeaCheck(roster.seaChecks, roster.rules), warTornNotes: null,
  combatOnly: true, characterDefaults: { rank: 2, stamina: 13 },
  registerShortcut({ button, overlay, open, close }) {
    button.innerHTML = shortcutLabel(t('battlesim.title'));
    registerPanelShortcut('KeyS', { getButton: () => button, getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close });
  },
});

export function initSim4304() { panel.init(); }
export function renderSim4304() { panel.render(); }
export function setSim4304Visible(visible) { panel.setVisible(visible); }

export { initSim4304 as init, renderSim4304 as render, setSim4304Visible as setVisible };
