import { currentBookId, currentPlaythrough, saveState } from "../../run-context.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { showAlert, showConfirm } from "../../../ui-helpers/confirm.js";
import { registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { createFabledPanel } from "./panel.js";
import { RISING_DEFAULTS } from "./rising-sun.js";

export function createRisingPanel(bookId, fights, seaChecks, combat, { combatOnly = false } = {}) {
  const sectionsFor = special => fights.filter(f=>f.special===special).map(f=>f.section);
  return createFabledPanel({ document, t, getRun: currentPlaythrough,
    getBookId: () => currentBookId, saveState, showAlert, showConfirm, getButtonRow: getPlayBtnRow,
    bookId, combatOnly, fights, characterDefaults:RISING_DEFAULTS,
    seaChecks, seaCheck:combat.risingSeaCheck, startFight:combat.startRisingFight,
    roundFight:combat.risingRound, fleeFight:combat.fleeRisingFight,
    extraFlags: combatOnly ? ['divineWrath', 'diseaseBlessing'] : ['divineWrath', 'diseaseBlessing', 'permanentStorms'],
    encounterOptions:[
      {key:'light',type:'checkbox',sections:sectionsFor('darkness')},
      {key:'subdue',type:'checkbox',sections:sectionsFor('subdue')},
      {key:'weaponBonus',min:0,max:12,sections:sectionsFor('subdue')},
      {key:'exchangedWeaponBonus',min:-2,max:12,sections:sectionsFor('exchangedWeapon')},
      {key:'crimsonArrow',type:'checkbox',sections:sectionsFor('poisonSpider')},
      {key:'divineWrathUse',type:'checkbox',sections:fights.map(f=>f.section)},
      {key:'enemyDamage',min:0,max:fights.find(f=>f.special==='morituriOutside').enemies[0].stamina-1,sections:sectionsFor('morituriOutside')},
    ],
    registerShortcut({ button, overlay, open, close }) {
      button.innerHTML = shortcutLabel(t('battlesim.title'));
      registerPanelShortcut('KeyS',{getButton:()=>button,getOverlay:()=>overlay,
        otherOverlayIds:ALL_PANEL_OVERLAY_IDS.filter(id=>id!==overlay.id),open,close});
    },
  });
}
