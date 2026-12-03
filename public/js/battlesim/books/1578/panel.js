// Connect the Lost Jedi combat panel to The Bounty Hunter's current run.
import {definition,ENCOUNTERS,RULES,loadRoster} from './definition.js';
import {createState} from './state.js';
import {createLostJediPanel} from '../../engines/lost-jedi/panel.js';
import {currentBookId,currentPlaythrough,saveState,apiFetch} from '../../run-context.js';
import {getPlayBtnRow} from '../../../play/charsheet.js';
import {showAlert,showConfirm} from '../../../ui-helpers/confirm.js';
import {registerPanelShortcut,shortcutLabel,ALL_PANEL_OVERLAY_IDS} from '../../../core/util.js';
import {t} from '../../../i18n.js';

export const loadData=()=>loadRoster(apiFetch);
export function bindBountyHunterPanel(book, getEncounters, getRules) {
  const store = createState(() => ({ currentBookId, currentPlaythrough, saveState }), book);
  return createLostJediPanel({definition:book,document,t,store,getRun:currentPlaythrough,getBookId:()=>currentBookId,
    getEncounters,getRules,getButtonRow:getPlayBtnRow,showAlert,showConfirm,
    registerShortcut({button,overlay,open,close}) {
      button.innerHTML=shortcutLabel(t('battlesim.title'));
      registerPanelShortcut('KeyS',{getButton:()=>button,getOverlay:()=>overlay,
        otherOverlayIds:ALL_PANEL_OVERLAY_IDS.filter(id=>id!==overlay.id),open,close});
    }});
}
const panel=bindBountyHunterPanel(definition,()=>ENCOUNTERS,()=>RULES);
export const initSim1578=()=>panel.init();
export const renderSim1578=()=>panel.render();
export const setSim1578Visible=visible=>panel.setVisible(visible);
export {initSim1578 as init,renderSim1578 as render,setSim1578Visible as setVisible};
