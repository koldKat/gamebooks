import { currentBookId, currentPlaythrough, saveState } from '../../run-context.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { showAlert, showConfirm } from '../../../ui-helpers/confirm.js';
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from '../../../core/util.js';
import { t } from '../../../i18n.js';
import { createLegendaryPanel } from './panel.js';
import { newValleyCharacter, VALLEY_PROFILES } from './character.js';
import { VALLEY_SETTINGS } from './valley-roster.js';

export function bindValleyPanel(definition, edition) {
  let panel;
  return {
    init() {
      const configuration = edition ? {
        fights: edition.fights, armies: edition.armies, naval: edition.naval,
        startFight: edition.startFight, startArmy: edition.startArmy, startNaval: edition.startNaval,
        displayName: edition.displayName,
        partySetup: {
          profiles: Object.fromEntries(Object.entries(VALLEY_PROFILES).map(([id, profile]) =>
            [id, { ...profile, name: edition.displayName(profile.name) }])),
          newCharacter(id) {
            const hero = newValleyCharacter(id);
            return { ...hero, name: edition.displayName(hero.name) };
          },
        },
      } : {};
      panel ||= createLegendaryPanel({
        document, t, getRun: currentPlaythrough, getBookId: () => currentBookId,
        saveState, showAlert, showConfirm, getButtonRow: getPlayBtnRow,
        registerShortcut({button, overlay, open, close}) {
          button.innerHTML = shortcutLabel(t('battlesim.title'));
          registerPanelShortcut('KeyS', {
            getButton: () => button, getOverlay: () => overlay,
            otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close,
          });
        },
      }, {
        ...configuration, bookId: definition.id, stateKey: definition.stateKey,
        i18nPrefix: definition.i18nPrefix, slaveDamageSettings: VALLEY_SETTINGS.slaves,
      });
      panel.init();
    },
    render() { panel?.render(); },
    setVisible(value) { panel?.setVisible(value); },
  };
}
