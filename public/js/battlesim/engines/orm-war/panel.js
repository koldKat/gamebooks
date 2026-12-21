import {createQuestState} from '../super-endless-quest/state.js';
import {createD20Forms} from '../d20/forms.js';
import {createOpponentEditor} from '../../opponents.js';
import {decorateOutcome} from '../../outcome.js';
import {startOrmFight, ormAction, validateOrmFight} from './combat.js';

const fields = ['hp','stat','power','infantry','vehicles','shadows','shadowCount'];
const armyFields = ['infantry','vehicles','shadows','shadowCount'];
const defaults = {hp:15,stat:4,power:0,infantry:0,vehicles:0,shadows:0,shadowCount:0};
const limit = key => ['stat','power'].includes(key) ? 1000
  : armyFields.includes(key) && key !== 'shadowCount' ? 100000000 : 1000000;

export function createOrmWarPanel({document,definition,t,getRoster,getChart,getRun,getBookId,saveState,
  getButtonRow,showAlert,showConfirm,registerShortcut}) {
  const id = definition.stateKey;
  const ui = createD20Forms(document,id,key => t(definition.i18nPrefix+'.'+key));
  const store = createQuestState(() => ({run:getRun(),bookId:getBookId(),definition,saveState}), {validateFight:validateOrmFight});
  let overlay,launch,mode,tie,editor,controls,right,start,reset,token,mountedRun,mountedOriginal;
  const player = new Map();
  const close = () => overlay?.classList.remove('active');
  const busy = state => state?.fight?.status === 'fighting';
  const relevant = key => key === 'hp' || (mode.value === 'army' ? armyFields.includes(key)
    : key === 'stat' || (key === 'power' && mode.value !== 'melee'));

  function layout() {
    for (const [key,input] of player) input.closest('label').hidden = !relevant(key);
    for (const input of editor.element.querySelectorAll('[data-stat]')) input.closest('label').hidden = !relevant(input.dataset.stat);
    tie.closest('label').hidden = mode.value !== 'army';
  }
  function change(callback, expected=token) {
    try {
      if (store.update(state => {state.history=state.history.slice(-199);return callback(state);},expected)) render();
    } catch {showAlert(ui.tr('invalid'));}
  }
  function render() {
    if (!overlay) return;
    const snapshot=store.snapshot();
    if (!snapshot) {token=null;mountedRun=mountedOriginal=null;close();return;}
    const fight=snapshot.state.fight;
    if (mountedRun !== snapshot.run || mountedOriginal !== snapshot.original) {
      const saved=fight?.player ?? snapshot.state.player;
      const enemy=fight?.opponent ?? snapshot.state.opponent;
      mode.value=fight?.mode ?? snapshot.state.mode ?? 'melee';
      tie.value=fight?.first ?? snapshot.state.first ?? 'player';
      for (const [key,input] of player) input.value=saved?.[key] ?? defaults[key];
      editor.set([{...defaults,...enemy,displayName:enemy?.name ?? ''}]);
      mountedRun=snapshot.run;mountedOriginal=snapshot.original;
      layout();
    }
    token=snapshot;
    const locked=busy(snapshot.state);
    for (const input of player.values()) input.disabled=locked;
    mode.disabled=tie.disabled=start.disabled=locked;
    reset.disabled=!fight;
    editor.lock(locked);
    controls.replaceChildren();
    if (locked) {
      const expected=snapshot;
      ui.button(controls,'round',() => change(state => {
        state.fight=ormAction(state.fight,{kind:'round',expectedRevision:fight.revision});
        return state;
      },expected));
    }
    right.replaceChildren();
    const status=ui.text(right,ui.tr(fight ? 'status.'+fight.status : 'ready'),'h4');
    status.className='bsim-side-title';
    decorateOutcome(status,fight?.status);
    if (fight) {
      ui.text(right,ui.tr(fight.mode==='army'?'strength':'endurance')+' · '+fight.player.name+': '+fight.player.hp+' / '+fight.initial.player);
      ui.text(right,ui.tr(fight.mode==='army'?'strength':'endurance')+' · '+fight.opponent.name+': '+fight.opponent.hp+' / '+fight.initial.opponent);
      const log=document.createElement('div');log.className='bsim-log';right.append(log);
      for (const event of fight.events.slice().reverse()) {
        const actor=event.side==='player'?fight.player.name:event.side==='opponent'?fight.opponent.name:ui.tr('draw');
        const details=event.dice ? event.dice[0]+' → '+event.playerTotal+' / '+event.dice[1]+' → '+event.enemyTotal+' · ' : '';
        ui.text(log,ui.tr('round')+' '+event.round+' · '+details+actor+' · '+ui.tr('damage')+' '+event.damage)
          .className=event.side==='player'?'bsim-log-success':event.side==='opponent'?'bsim-log-danger':'bsim-log-accent';
      }
    }
    if (snapshot.state.history.length) {
      ui.text(right,ui.tr('history'),'h4').className='bsim-side-title';
      for (const item of snapshot.state.history.slice(-30).reverse()) {
        if (item.outcome==='cancelled') continue;
        decorateOutcome(ui.text(right,item.enemy+' · '+ui.tr('status.'+item.outcome)),item.outcome);
      }
    }
    for (const child of right.children) child.classList.add('bsim-report');
  }
  function init() {
    if (overlay) return;
    overlay=document.createElement('div');overlay.id=id+'-overlay';overlay.className='inv-overlay';
    overlay.innerHTML='<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title"></span><button type="button" class="inv-close-btn">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"></div><div class="bsim-col bsim-col-right"></div></div></div>';
    overlay.querySelector('.inv-modal-title').textContent=ui.tr('title');
    const closer=overlay.querySelector('.inv-close-btn');closer.setAttribute('aria-label',t('btn.close'));closer.addEventListener('click',close);
    const left=overlay.querySelector('.bsim-col-left');right=overlay.querySelector('.bsim-col-right');
    mode=ui.field(left,'mode',{entries:['melee','firefight','vehicle','army'].map(key=>[key,ui.tr(key)])});
    ui.text(left,ui.tr('rules'));
    const setup=ui.group(left,'player',true);
    for (const key of fields) player.set(key,ui.field(setup,key,{type:'number',min:key==='hp'?1:0,max:limit(key),value:defaults[key]}));
    const presets=getRoster().map(item=>({...defaults,...item,displayName:item.name}));
    editor=createOpponentEditor({document,id,t,language:definition.language,
      fields:fields.map(key=>({key,label:ui.tr(key),min:key==='hp'?1:0,max:limit(key),defaultValue:defaults[key]})),
      presets,onSelect(item){if(item.mode)mode.value=item.mode;layout();}});
    editor.set([{...defaults,displayName:''}]);editor.fixCount(true);left.append(editor.element);
    tie=ui.field(left,'tieFirst',{entries:[['player',ui.tr('player')],['enemy',ui.tr('enemy')]]});
    mode.addEventListener('change',layout);layout();
    start=ui.button(left,'start',() => change(state => {
      if (busy(state)) return null;
      const enemy=editor.read()[0];
      const you=Object.fromEntries([...player].map(([key,input])=>[key,ui.number(input)]));
      state.fight=startOrmFight(mode.value,{...you,name:ui.tr('player')},
        {...enemy,name:enemy.displayName||ui.tr('enemy')},{chart:getChart(),tieFirst:tie.value});
      return state;
    }));
    controls=document.createElement('div');left.append(controls);
    reset=ui.button(left,'reset',() => {
      const expected=token;
      if (!expected?.state.fight) return;
      const restore=()=>change(state=>{
        const fight=state.fight;
        state.fight=null;
        // Keep the initial setup available after reset without recording an outcome.
        state.mode=fight.mode;
        state.first=fight.first;
        state.player={...fight.player,hp:fight.initial.player};
        state.opponent={...fight.opponent,hp:fight.initial.opponent};
        return state;
      },expected);
      if (busy(expected.state)) showConfirm(ui.tr('resetConfirm'),restore);else restore();
    });
    document.body.append(overlay);
    launch=document.createElement('button');launch.id=id+'-btn';launch.style.display='none';getButtonRow().append(launch);
    launch.addEventListener('click',()=>{render();overlay.classList.add('active');});
    registerShortcut({button:launch,overlay,open:()=>launch.click(),close});
    let backdrop=false;overlay.addEventListener('mousedown',event=>{backdrop=event.target===overlay;});
    overlay.addEventListener('click',event=>{if(backdrop&&event.target===overlay)close();});
    overlay.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();close();}});
  }
  return {init,render,setVisible(value){if(launch)launch.style.display=value?'':'none';if(!value)close();}};
}
