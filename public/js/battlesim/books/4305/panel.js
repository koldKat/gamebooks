import { currentBookId, currentPlaythrough, saveState } from "../../run-context.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { showAlert, showConfirm } from "../../../ui-helpers/confirm.js";
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { createFabledPanel } from "../../engines/fabled-lands/panel.js";

import { BLOOD_DARK_DEFAULTS, createBloodDarkSeaCheck } from '../../engines/fabled-lands/blood-dark-sea.js';
import { definition, roster } from './definition.js';

const panel = createFabledPanel({ document, t, getRun: currentPlaythrough,
  getBookId: () => currentBookId, saveState, showAlert, showConfirm, getButtonRow: getPlayBtnRow,
  bookId: definition.id, fights: roster.fights, seaChecks: roster.seaChecks,
  seaCheck: createBloodDarkSeaCheck(roster.seaChecks, roster.rules), warTornNotes: null,
  combatOnly: true, combatSeaKinds: ['naval', 'tavern', 'kraken', 'ram', 'hydras', 'raiders'],
  seaShipKinds: ['kraken'], characterDefaults: BLOOD_DARK_DEFAULTS,
  registerShortcut({ button, overlay, open, close }) {
    button.innerHTML = shortcutLabel(t('battlesim.title'));
    registerPanelShortcut('KeyS', { getButton: () => button, getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close });
  },
});

export function initSim4305() { panel.init(); }
export function renderSim4305() { panel.render(); }
export function setSim4305Visible(visible) { panel.setVisible(visible); }

export { initSim4305 as init, renderSim4305 as render, setSim4305Visible as setVisible };
