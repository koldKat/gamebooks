import {currentBookId,currentPlaythrough,saveState} from "../../run-context.js";
import {getPlayBtnRow} from "../../../play/charsheet.js";
import {showAlert,showConfirm} from "../../../ui-helpers/confirm.js";
import {registerPanelShortcut,shortcutLabel,ALL_PANEL_OVERLAY_IDS} from "../../../core/util.js";
import {t} from "../../../i18n.js";
import {createUrowenPanel} from "../../engines/urowen/panel.js";
import {UROWEN_SOURCE} from "../../engines/urowen/roster.js";
import {definition} from "./definition.js";

export function connectUrowenPanel(config,getSource) {
  return createUrowenPanel({definition:config,getSource,document,t,getRun:currentPlaythrough,
    getBookId:()=>currentBookId,saveState,showAlert,showConfirm,getButtonRow:getPlayBtnRow,
    registerShortcut({button,overlay,open,close}) {
      button.innerHTML=shortcutLabel(t('battlesim.title'));
      registerPanelShortcut('KeyS',{getButton:()=>button,getOverlay:()=>overlay,
        otherOverlayIds:ALL_PANEL_OVERLAY_IDS.filter(id=>id!==overlay.id),open,close});
    },
  });
}

let panel;

export function initSim550(){(panel??=connectUrowenPanel(definition,()=>UROWEN_SOURCE)).init();}
export function renderSim550(){panel?.render();}
export function setSim550Visible(visible){panel?.setVisible(visible);}

export { initSim550 as init, renderSim550 as render, setSim550Visible as setVisible };
