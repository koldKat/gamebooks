import { currentBookId, currentPlaythrough, saveState } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { ALL_PANEL_OVERLAY_IDS, registerPanelShortcut, shortcutLabel } from '../../../core/util.js';
import { t } from '../../../i18n.js';
import { createFabledPanel } from '../../engines/fabled-lands/panel.js';
import { HIDDEN_DEFAULTS, createHiddenCombat } from '../../engines/fabled-lands/hidden-faces.js';
import { definition, roster } from './definition.js';

const combat = createHiddenCombat(roster.rules, () => roster.seaChecks);
const panel = createFabledPanel({
  document, t, getRun: currentPlaythrough, getBookId: () => currentBookId,
  saveState, showAlert, showConfirm, getButtonRow: getPlayBtnRow,
  bookId: definition.id, fights: roster.fights, seaChecks: roster.seaChecks,
  combatOnly: true, combatSeaKinds: ['boarding'], seaShipKinds: ['boarding'],
  characterDefaults: HIDDEN_DEFAULTS, extraFlags: ['defenceThroughFaith'],
  startFight: combat.startHiddenFight, roundFight: combat.hiddenRound,
  fleeFight: combat.fleeHiddenFight, cancelFight: combat.cancelHiddenFight, seaCheck: combat.hiddenSeaCheck,
  registerShortcut({ button, overlay, open, close }) {
    button.innerHTML = shortcutLabel(t('battlesim.title'));
    registerPanelShortcut('KeyS', {
      getButton: () => button, getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close,
    });
  },
});

export function initSim4307() { panel.init(); }
export function renderSim4307() { panel.render(); }
export function setSim4307Visible(visible) { panel.setVisible(visible); }

export { initSim4307 as init, renderSim4307 as render, setSim4307Visible as setVisible };
