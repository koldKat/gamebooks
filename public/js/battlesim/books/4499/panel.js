import {definition} from './definition.js';
import {createOrmWarPanel} from '../../engines/orm-war/panel.js';
import {createOrmCatalog} from '../../engines/orm-war/data.js';
import {currentBookId,currentPlaythrough,saveState,apiFetch} from '../../run-context.js';
import {getPlayBtnRow} from '../../../play/charsheet.js';
import {showAlert,showConfirm} from '../../../ui-helpers/confirm.js';
import {registerPanelShortcut,shortcutLabel,ALL_PANEL_OVERLAY_IDS} from '../../../core/util.js';
import {t} from '../../../i18n.js';
const catalog=createOrmCatalog(definition.id);
export const loadData=()=>catalog.load(apiFetch);
const panel=createOrmWarPanel({document,definition,t,getRoster:catalog.getRoster,getChart:catalog.getChart,
  getRun:currentPlaythrough,getBookId:()=>currentBookId,saveState,getButtonRow:getPlayBtnRow,showAlert,showConfirm,
  registerShortcut({button,overlay,open,close}){
    button.innerHTML=shortcutLabel(t('battlesim.title'));
    registerPanelShortcut('KeyS',{getButton:()=>button,getOverlay:()=>overlay,
      otherOverlayIds:ALL_PANEL_OVERLAY_IDS.filter(id=>id!==overlay.id),open,close});
  }});
export const initSim4499=()=>panel.init();
export const renderSim4499=()=>panel.render();
export const setSim4499Visible=value=>panel.setVisible(value);
export {initSim4499 as init,renderSim4499 as render,setSim4499Visible as setVisible};
