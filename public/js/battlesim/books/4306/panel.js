import { currentBookId, currentPlaythrough, saveState } from "../../run-context.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { showAlert, showConfirm } from "../../../ui-helpers/confirm.js";
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { createFabledPanel } from "../../engines/fabled-lands/panel.js";

import { HOWLING_DEFAULTS, createHowlingSeaCheck } from '../../engines/fabled-lands/howling-darkness.js';
import { definition, roster } from './definition.js';

const panel = createFabledPanel({ document, t, getRun: currentPlaythrough,
  getBookId: () => currentBookId, saveState, showAlert, showConfirm, getButtonRow: getPlayBtnRow,
  bookId: definition.id, fights: roster.fights, seaChecks: roster.seaChecks,
  seaCheck: createHowlingSeaCheck(roster.seaChecks, roster.rules), warTornNotes: null,
  combatOnly: true, characterDefaults: HOWLING_DEFAULTS,
  registerShortcut({ button, overlay, open, close }) {
    button.innerHTML = shortcutLabel(t('battlesim.title'));
    registerPanelShortcut('KeyS', { getButton: () => button, getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close });
  },
});

export function initSim4306() { panel.init(); }
export function renderSim4306() { panel.render(); }
export function setSim4306Visible(visible) { panel.setVisible(visible); }

export { initSim4306 as init, renderSim4306 as render, setSim4306Visible as setVisible };
