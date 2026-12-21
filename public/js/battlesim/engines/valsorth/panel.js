import {createQuestState} from '../super-endless-quest/state.js';
import {createD20Forms} from '../d20/forms.js';
import {createOpponentEditor} from '../../opponents.js';
import {decorateOutcome, renderHistory} from '../../outcome.js';
import {armors, weapons, shields, spellCosts, defaults, startFight, combatStats, availableActions, resolveAction, validateFight} from './combat.js';

export function createValsorthPanel(getContext, definition, encounters) {
  const context = () => getContext();
  const id = definition.stateKey;
  const ui = createD20Forms(document,id,key=>context().t(`${definition.i18nPrefix}.${key}`));
  const store = createQuestState(()=>({...context(),definition}),{validateFight});
  const numeric = {hp:[1,9999],maxHp:[1,9999],str:[-20,30],dex:[-20,30],int:[-20,30],wis:[-20,30],
    essence:[0,9999],magnitude:[0,5],arrows:[0,9999],bowRank:[0,2],dualRank:[0,2],strengthLoss:[0,30],
    strengthPotions:[0,999],speedPotions:[0,999],furyUses:[0,999],missileCharges:[0,999],healingPotions:[0,999],greaterHealingPotions:[0,999]};
  const switches = ['unarmed','defensive','athletics','medallion','ring','necklace','gauntlet','dagger','hasBow','disintegrateCharge','medicine','poisoned','magicBlocked'];
  const fields={}, checks={}, known={}, scrolls={}, equipmentChoices={ownedWeapons:{},ownedArmors:{},ownedShields:{}};
  let overlay,launcher,editor,report,setup,actions,start,reset,target,action,resolve,encounterField,ruleNote;
  let token,mountedRun,mountedOriginal;

  const close=()=>overlay?.classList.remove('active');
  const caption=entry=>`§${entry.section} · ${entry.name}`;
  const custom=()=>({displayName:ui.tr('opponent'),attack:2,defense:10,hp:10,damage:4});
  const selectedPreset=()=>encounters.find(entry=>entry.key===encounterField.value);
  const options=values=>Object.keys(values).map(key=>[key,ui.tr(key)]);
  const actionLabel=key=>key.includes(':')?`${ui.tr('equip')} ${ui.tr(key.split(':')[1])}`:ui.tr(key);
  const readPlayer=()=>({...Object.fromEntries(Object.keys(numeric).map(key=>[key,ui.number(fields[key])])),
    ...Object.fromEntries(Object.keys(checks).map(key=>[key,checks[key].checked])),
    weapon:fields.weapon.value,armor:fields.armor.value,shield:fields.shield.value,
    known:Object.keys(known).filter(key=>known[key].checked),scrolls:Object.keys(scrolls).filter(key=>scrolls[key].checked),
    ...Object.fromEntries(Object.entries(equipmentChoices).map(([field,choices])=>[field,Object.keys(choices).filter(key=>choices[key].checked)]))});

  function showSetup() {
    const preset=selectedPreset(),rules=preset?.rules??{};
    fields.enemyHp.closest('label').hidden=!rules.carryEnemy;
    fields.wounds.closest('label').hidden=!rules.carryWounds;
    fields.skip.closest('label').hidden=!rules.skipSetup;
    fields.trapped.closest('label').hidden=!rules.web;
    ruleNote.textContent=[rules.noMagic&&ui.tr('noMagic'),rules.unarmed&&ui.tr('unarmedRule'),
      rules.kiena&&ui.tr('kienaRule'),rules.carryEnemy&&ui.tr('carryEnemy'),rules.carryWounds&&ui.tr('carryWounds'),
      preset?.limit&&`${ui.tr('roundLimit')}: ${preset.limit}`,preset?.opening&&`${ui.tr('opening')}: ${preset.opening}`].filter(Boolean).join(' · ');
    editor.fixCount(Boolean(preset));
  }

  function choosePreset() {
    const preset=selectedPreset();
    editor.set(preset?preset.enemies.map(enemy=>({...enemy,displayName:enemy.name})):[custom()]);
    fields.enemyHp.value=preset?.enemies[0].hp??1;
    fields.enemyHp.max=preset?.enemies[0].hp??9999;
    fields.wounds.value=0;fields.skip.value=0;fields.trapped.checked=false;showSetup();
  }

  function replaceOptions(select,entries) {
    const previous=select.value;
    if (JSON.stringify([...select.options].map(option=>[option.value,option.textContent]))===JSON.stringify(entries)) return;
    select.replaceChildren(...entries.map(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;return option;}));
    if(entries.some(([value])=>value===previous))select.value=previous;
    select.dispatchEvent(new Event('change',{bubbles:true}));
  }

  function display(state) {
    report.replaceChildren();const fight=state.fight;
    const title=ui.text(report,ui.tr(fight?`status.${fight.status}`:'ready'),'h4');title.className='bsim-side-title';decorateOutcome(title,fight?.status);
    if(fight) {
      ui.text(report,fight.opponent.name);const stats=combatStats(fight);
      ui.text(report,`${ui.tr('hp')}: ${fight.player.hp}/${fight.player.maxHp} · ${ui.tr('essence')}: ${fight.player.essence} · ${ui.tr('arrows')}: ${fight.player.arrows}`);
      ui.text(report,`${ui.tr('attackStat')}: ${stats.attack} · ${ui.tr('defense')}: ${stats.defense} · ${ui.tr('damage')}: ${stats.damage} · ${ui.tr('reduction')}: ${stats.reduction}`);
      ui.text(report,`${ui.tr('round')}: ${fight.round} · ${ui.tr('wounds')}: ${fight.wounds} · ${ui.tr('opening')}: ${fight.opening}`);
      if(fight.opponent.rules?.kiena)ui.text(report,`Kiena: ${fight.allyHp}/16`);
      for(const enemy of fight.enemies) ui.text(report,`${enemy.name}: ${enemy.hp}/${enemy.maxHp}`).className=enemy.hp?'':'bsim-log-danger';
      if(fight.stung)ui.text(report,ui.tr('stung')).className='bsim-log-danger';
      if(fight.destination!=null)ui.text(report,`${ui.tr('continue')} ${typeof fight.destination==='number'?fight.destination:ui.tr('localA')}`).className='bsim-log-accent';
      const log=document.createElement('div');log.className='bsim-log';report.append(log);
      for(const line of fight.log.slice(-60).reverse()) {
        if(line.actor==='spell'){ui.text(log,`${ui.tr(line.spell)} · ${ui.tr(line.source)}`).className='bsim-log-accent';continue;}
        if(line.actor==='equip'||line.actor==='recovery'){ui.text(log,`${ui.tr(line.actor)} · ${ui.tr(line.item)}`).className='bsim-log-accent';continue;}
        const actor=line.actor==='enemy'?fight.enemies[line.index]?.name:line.actor==='ally'?ui.tr('ally'):ui.tr('player');
        const damage=line.hit?` · ${ui.tr('damage')} ${line.damage}`:'';
        const formula=line.defense==null?`${line.die} + (${line.bonus})`:`${line.die} + (${line.bonus}) / ${line.defense}`;
        ui.text(log,`${actor}: ${formula} · ${ui.tr(line.hit?'hit':'miss')}${damage}`).className=`bsim-log-${line.hit?(line.actor==='enemy'?'danger':'success'):'accent'}`;
      }
    }
    if(state.history.length){ui.text(report,ui.tr('history'),'h4').className='bsim-side-title';const list=document.createElement('div');report.append(list);renderHistory(list,state.history.slice(-30).reverse(),row=>`${row.enemy} · ${ui.tr(`status.${row.outcome}`)}`);}
  }

  function render() {
    if(!overlay)return;
    const snapshot=store.snapshot();if(!snapshot){token=mountedRun=mountedOriginal=null;report.replaceChildren();close();return;}
    const state=snapshot.state,fight=state.fight,active=fight?.status==='fighting';
    if(snapshot.run!==mountedRun||snapshot.original!==mountedOriginal) {
      const player=state.player??defaults, saved=state.setup;
      for(const key of [...Object.keys(numeric),'weapon','armor','shield'])fields[key].value=player[key]??defaults[key];
      for(const key of Object.keys(checks))checks[key].checked=!!player[key];
      for(const key of Object.keys(known))known[key].checked=player.known?.includes(key)??false;
      for(const key of Object.keys(scrolls))scrolls[key].checked=player.scrolls?.includes(key)??false;
      for(const [field,choices] of Object.entries(equipmentChoices))for(const key of Object.keys(choices))choices[key].checked=player[field]?.includes(key)??false;
      encounterField.value=saved?.key??'';
      if(saved){editor.set(saved.enemies);fields.enemyHp.value=saved.enemyHp??1;fields.wounds.value=saved.wounds??0;fields.skip.value=saved.skip??0;fields.trapped.checked=!!saved.trapped;}
      else choosePreset();
      fields.enemyHp.max=selectedPreset()?.enemies[0].hp??9999;
      showSetup();mountedRun=snapshot.run;mountedOriginal=snapshot.original;
    }
    token=snapshot;const readOnly=context().isReadOnly();
    for(const input of setup.querySelectorAll('input,select,button'))input.disabled=readOnly||active;
    editor.lock(readOnly||active);start.disabled=readOnly||active;reset.disabled=readOnly||!fight;
    actions.hidden=!active;
    if(active) {
      replaceOptions(target,fight.enemies.flatMap((enemy,index)=>enemy.hp>0?[[String(index),enemy.name]]:[]));
      replaceOptions(action,availableActions(fight,Number(target.value)).map(key=>[key,actionLabel(key)]));
    }
    target.disabled=action.disabled=resolve.disabled=readOnly||!active;
    display(state);
  }

  function change(operation) {
    if(!token||context().isReadOnly())return;
    try {if(store.update(operation,token)) render();}
    catch {context().showAlert(ui.tr('invalid'));}
  }

  function startBattle() {
    change(state=>{
      const preset=selectedPreset(), rows=editor.read();
      const enemies=rows.map(row=>({name:row.displayName||ui.tr('opponent'),attack:row.attack,defense:row.defense,hp:row.hp,damage:row.damage}));
      const encounter=preset?{...preset,enemies}:{name:enemies.map(enemy=>enemy.name).join(' / '),enemies};
      const data={enemyHp:preset?.rules?.carryEnemy?ui.number(fields.enemyHp):null,wounds:ui.number(fields.wounds),skip:ui.number(fields.skip),trapped:fields.trapped.checked};
      state.setup={key:preset?.key??'',enemies:rows,...data};state.fight=startFight(readPlayer(),encounter,data);state.history=state.history.slice(-199);return state;
    });
  }

  function init() {
    if(overlay)return;
    overlay=document.createElement('div');overlay.id=`${id}-overlay`;overlay.className='inv-overlay';
    overlay.innerHTML='<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title"></span><button type="button" class="inv-close-btn">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"></div><div class="bsim-col bsim-col-right"></div></div></div>';
    overlay.querySelector('.inv-modal-title').textContent=ui.tr('title');const closer=overlay.querySelector('.inv-close-btn');closer.setAttribute('aria-label',context().t('btn.close'));closer.addEventListener('click',close);
    const left=overlay.querySelector('.bsim-col-left');report=overlay.querySelector('.bsim-col-right');
    ui.text(left,ui.tr('rules'));setup=ui.group(left,'setup',true);
    for(const key of ['hp','maxHp','str','dex','int','wis','essence','magnitude']){
      const [min,max]=numeric[key];fields[key]=ui.field(setup,key,{type:'number',value:defaults[key],min,max});}
    fields.weapon=ui.field(setup,'weapon',{entries:options(weapons),value:defaults.weapon});fields.armor=ui.field(setup,'armor',{entries:options(armors),value:defaults.armor});fields.shield=ui.field(setup,'shield',{entries:options(shields),value:defaults.shield});
    const equipment=ui.group(setup,'equipment');
    for(const key of Object.keys(numeric).slice(8)){const [min,max]=numeric[key];fields[key]=ui.field(equipment,key,{type:'number',value:defaults[key],min,max});}
    for(const key of switches)checks[key]=ui.checkbox(equipment,key==='dagger'?'offhandDagger':key);
    for(const [field,catalog] of [['ownedWeapons',weapons],['ownedArmors',armors],['ownedShields',shields]]) {
      const group=ui.group(equipment,field);
      for(const key of Object.keys(catalog).filter(key=>key!=='none'))equipmentChoices[field][key]=ui.checkbox(group,key);
    }
    const magic=ui.group(setup,'magic');for(const key of Object.keys(spellCosts))known[key]=ui.checkbox(magic,key);
    const items=ui.group(setup,'scroll');for(const key of ['missile','magicWeapon','disintegrate'])scrolls[key]=ui.checkbox(items,key);
    encounterField=ui.field(setup,'encounter',{entries:[['',ui.tr('custom')],...encounters.map(entry=>[entry.key,caption(entry)])]});encounterField.addEventListener('change',choosePreset);
    const labels={opponents:'opponents',add:'add',remove:'remove',name:'name'};
    editor=createOpponentEditor({document,id,t:key=>ui.tr(labels[key.split('.').at(-1)]),fields:[{key:'attack',label:ui.tr('attackStat'),min:-99,max:99,defaultValue:2},{key:'defense',label:ui.tr('defense'),min:0,max:99,defaultValue:10},{key:'hp',label:ui.tr('hp'),min:1,max:9999,defaultValue:10},{key:'damage',label:ui.tr('damage'),min:0,max:9999,defaultValue:4}],presets:encounters.flatMap(entry=>entry.enemies.map(enemy=>({...enemy,displayName:enemy.name})))});
    setup.append(editor.element);ruleNote=ui.text(setup,'');
    fields.enemyHp=ui.field(setup,'enemyHp',{type:'number',value:1,min:1,max:9999});fields.wounds=ui.field(setup,'wounds',{type:'number',value:0,min:0,max:9999});fields.skip=ui.field(setup,'skip',{type:'number',value:0,min:0,max:3});fields.trapped=ui.checkbox(setup,'trapped');
    choosePreset();start=ui.button(left,'start',startBattle);
    actions=ui.group(left,'actions',true);target=ui.field(actions,'target',{entries:[['0','']]});action=ui.field(actions,'action',{entries:[['attack',ui.tr('attack')]]});target.addEventListener('change',()=>{if(token?.state.fight?.status==='fighting')replaceOptions(action,availableActions(token.state.fight,Number(target.value)).map(key=>[key,actionLabel(key)]));});
    resolve=ui.button(actions,'roll',()=>change(state=>{state.fight=resolveAction(state.fight,action.value,Number(target.value));return state;}));
    reset=ui.button(left,'reset',()=>change(state=>{state.fight=null;return state;}));
    document.body.append(overlay);launcher=document.createElement('button');launcher.id=`${id}-btn`;launcher.style.display='none';launcher.innerHTML=context().shortcutLabel(context().t('battlesim.title'));context().getPlayBtnRow().append(launcher);
    launcher.addEventListener('click',()=>{render();if(token)overlay.classList.add('active');});
    context().registerPanelShortcut('KeyS',{getButton:()=>launcher,getOverlay:()=>overlay,otherOverlayIds:context().ALL_PANEL_OVERLAY_IDS.filter(key=>key!==overlay.id),open:()=>launcher.click(),close});
    let backdrop=false;overlay.addEventListener('mousedown',event=>{backdrop=event.target===overlay;});overlay.addEventListener('click',event=>{if(backdrop&&event.target===overlay)close();});overlay.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();close();}});
  }
  return {init,render,setVisible(value){if(launcher)launcher.style.display=value?'':'none';if(!value)close();}};
}
