import * as combat from './core.js';
import {createOpponentEditor} from '../../opponents.js';
import {decorateOutcome} from '../../outcome.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const active = fight => fight?.status === 'active';
const baseFields = ['skill','skillInitial','stamina','staminaInitial','luck','luckInitial','gold','provisions','potionUses','attackModifier','nextFightPenalty'];

export function createFantasyPanel({document,definition,state,getRoster,getSettings,t,getRun,getBookId,
  getButtonRow,showAlert,showConfirm,registerShortcut = () => {}}) {
  let fields = baseFields;
  const ID = definition.stateKey, el = key => document.getElementById(ID+'-'+key);
  const tk = (key,params) => t(definition.i18nPrefix+'.'+key,params);
  const button = key => `<button type="button" class="bsim-action-btn" id="${ID}-${key}">${escape(tk(key))}</button>`;
  const field = key => `<label class="inv-edit-row"><span>${escape(tk(key))}</span><input class="inv-edit-input" id="${ID}-${key}" type="number" min="${getSettings().fieldMinimums?.[key]??(key==='attackModifier'||key==='nextFightPenalty'?-1000:key.endsWith('Initial')?1:0)}" max="${getSettings().fieldMaximums?.[key]??(key==='potionUses'?1:key==='nextFightPenalty'?0:key==='attackModifier'?1000:10000)}" step="1" required></label>`;
  let editor, shownRun, editorRun, rendered;
  const presetId = entry => entry.presetId ?? entry.section;
  const preset = () => getRoster().find(entry => presetId(entry) === el('encounter').value);
  const startingOpponents = entry => entry ? entry.enemies.slice(0, entry.initialOpponentCount ?? entry.enemies.length) : [{}];
  const items = () => getSettings().items;
  const profiles = () => getSettings().characterProfiles;
  function rollCharacter() {
    const defaults = getSettings().defaults;
    const profile = profiles()?.find(candidate => candidate.key === el('profile').value);
    return combat.newCharacter(profile ? {...defaults, ...profile.defaults, profile:profile.key} : defaults);
  }
  const isStatUnavailable = (key,row) => row.unavailableStats?.includes(key);
  const selectedItem = key => !key || Boolean(el('item-'+key)?.checked);
  function close(){el('overlay')?.classList.remove('active');rendered=null;}
  function change(update) {
    if (shownRun !== getRun() || Number(getBookId()) !== definition.id || !el('overlay')?.classList.contains('active')) {close();return;}
    try {if(state.change(update))render(true);} catch {showAlert(tk('invalid'));}
  }
  function confirm(key,update) {
    const run=getRun(),before=state.read();
    showConfirm(tk(key),()=>{if(run===getRun() && before===state.read())change(update);});
  }
  function readCharacter() {
    const character = {...state.read()?.character,items:{},potion:el('potion').value};
    if (profiles()) character.profile = el('profile').value;
    for(const key of fields){
      const input=el(key),raw=input.value.trim(),value=Number(raw);
      if(!raw||!Number.isSafeInteger(value)||value<Number(input.min)||value>Number(input.max)){input.closest('details')?.setAttribute('open','');input.focus();throw new RangeError('Invalid character');}
      character[key]=value;
    }
    for(const item of items())character.items[item.key]=item.slot==='weapon'?el('weapon').value===item.key:el('item-'+item.key).checked;
    return combat.validateCharacter(character);
  }
  const setup = () => ({section:el('encounter').value,opponents:editor.snapshot(),applyEntry:el('applyEntry').checked});
  function saveSetup(){
    if(shownRun!==getRun()||active(state.read()?.fight))return;
    state.change(data=>{data.setup=setup();});rendered=state.read();
  }
  function notes(){
    const entry=preset(),locked=active(state.read()?.fight);
    for (const [key, availability] of Object.entries(getSettings().fieldVisibility ?? {})) {
      el(key).closest('label').hidden = Boolean(
        availability.profiles && !availability.profiles.includes(el('profile')?.value) ||
        availability.sections && !availability.sections.includes(entry?.section));
    }
    el('notes').textContent=(entry?.printedRules??[]).map(text=>text.replace(/<[^>]*>/g,'')).join(' ');
    el('applyEntryRow').hidden=Boolean(entry?.removeOpponentsByDie) ||
      !entry?.entry&&!entry?.entryEnemyStaminaGain&&!entry?.entryCheck&&!entry?.consumeItem&&
      !entry?.terrorEntry&&!entry?.openingSkillKill&&!entry?.openingOpponentRemoval&&
      !entry?.bloodStaminaDivisor&&!entry?.entryWeaponFaith&&!entry?.entryLuckItems&&!entry?.randomCountOptional&&
      !entry?.entryOpponentRoll&&!entry?.entryEffectsByDie&&!entry?.entryEffect&&
      !entry?.alternateCombatant?.personalEntryDamage&&!entry?.alternateCombatant?.personalEntrySkillLoss&&
      entry?.countCombat?.startingDieBonus === undefined;
    el('applyEntry').disabled=locked;
    if (getSettings().showRequiredGear) {
      const weapon = items().find(item=>item.key===el('weapon').value);
      const missing = !locked && Boolean(entry?.requiredItem &&
        entry.requiredItem!==weapon?.key && !selectedItem(entry.requiredItem) ||
        entry?.requiredMagicWeapon && !weapon?.magical);
      el('start').disabled = missing || locked || !state.read()?.character?.stamina;
      el('equipmentNote').hidden = !missing;
    }
    el('bypass').hidden=!entry?.bypass;
    el('bypass').textContent=entry?.bypass?.label??tk('bypass');
    const bypass = entry?.bypass;
    const canBypass = selectedItem(bypass?.requiredItem) || (bypass?.alternativeItem && selectedItem(bypass.alternativeItem));
    el('bypass').disabled=locked||!state.read()?.character?.stamina||!canBypass;
    const chain = getSettings().combatRules?.chainBypassItem;
    if (chain) {
      el('bindEnemy').hidden=!entry;
      el('bindEnemy').disabled=locked||!entry||!state.read()?.character?.stamina||!selectedItem(chain);
    }
  }
  function report(data,fight){
    data.fight=fight;
    for(const event of fight.events){
      const before=data.log.length;
      if(event.kind==='attack')data.log.push(tk('attack',event));
      if(event.kind==='secondAttack')data.log.push(tk('secondAttack',event));
      if(event.kind==='enemySecondAttack')data.log.push(tk('enemySecondAttack',event));
      if(event.kind==='bowShot')data.log.push(tk(event.hit?'bowHit':'bowMiss',{n:event.total}));
      if(event.kind==='bowStringBreak')data.log.push(tk('bowStringBreak'));
      if(event.kind==='bowAlternative')data.log.push(tk(event.hit?'bowAlternativeHit':'bowAlternativeMiss',{n:event.total}));
      if(event.kind==='openingSkill')data.log.push(tk(event.hit?'openingSkillHit':'openingSkillMiss',{n:event.total}));
      if(event.kind==='removedOpponents')data.log.push(tk('removedOpponents',event));
      if(event.kind==='decisiveRoll')data.log.push(tk(event.success?'decisiveRollHit':'decisiveRollMiss',
        {dice:event.second===null?event.first:event.first+' + '+event.second}));
      if(event.kind==='projectileRoll')data.log.push(tk(event.hit?'projectileRollHit':'projectileRollMiss',event));
      if(event.kind==='openingActionsRemaining')data.log.push(tk('openingActionsRemaining',event));
      if(event.kind==='allyAttack')data.log.push(tk('allyAttack',event));
      if(event.kind==='allyHandlesOpponent')data.log.push(tk('allyHandlesOpponent',event));
      if(event.kind==='allyFallen')data.log.push(tk('allyFallen',event));
      if(event.kind==='luckRecovery')data.log.push(tk('luckRecovery',event));
      if(event.kind==='countedHit')data.log.push(tk('countedHit',event));
      if(event.kind==='disarmProgress')data.log.push(tk('disarmProgress',event));
      if(event.kind==='automaticRound')data.log.push(tk('automatic.'+event.direction));
      if(event.kind==='luck')data.log.push(tk('luckResult',{n:event.total,result:tk(event.lucky?'lucky':'unlucky')}));
      if(event.kind==='damage')data.log.push(tk('damage',{name:event.target==='player'?tk('you'):event.target,n:event.damage}));
      if(event.kind==='extraDamage')data.log.push(tk('extraDamage',{n:event.damage}));
      if(event.kind==='antidoteUsed')data.log.push(tk('antidoteUsed',{n:event.remaining}));
      if(event.kind==='combatInterlude')data.log.push(tk('combatInterlude',{n:event.destination}));
      if(event.kind==='brokeFree')data.log.push(tk('brokeFree'));
      if(event.kind==='bleedingDeadline')data.log.push(tk('bleedingDeadline',{n:event.rounds}));
      if(event.kind==='infectionGain')data.log.push(tk('infectionGain',event));
      if(event.kind==='faithLoss')data.log.push(tk('faithLoss',event));
      if(event.kind==='faithRecovery')data.log.push(tk('faithRecovery',event));
      if(event.kind==='willGain'||event.kind==='willLoss')data.log.push(tk(event.kind,event));
      if(event.kind==='formReverted'||event.kind==='formLost')data.log.push(tk(event.kind,event));
      if(event.kind==='honourLoss')data.log.push(tk('honourLoss',event));
      if(event.kind==='enemySkillChanged')data.log.push(tk('enemySkillChanged',event));
      if(event.kind==='armourLost')data.log.push(tk('armourLost', {name:items().find(item=>item.key===event.item)?.label}));
      if(event.kind==='poisonDamage')data.log.push(tk('poisonDamage',{n:event.damage}));
      if(event.kind==='poisonPoints')data.log.push(tk('poisonPoints',event));
      if(event.kind==='encounterRoll')data.log.push(tk('encounterRoll',{n:event.total}));
      if(event.kind==='attackMiss')data.log.push(tk('attackMiss'));
      if(event.kind==='markedInjury')data.log.push(tk('markedInjury'));
      if(event.kind==='encounterCheck')data.log.push(tk('encounterCheck',{
        name:event.enemy ?? tk('you'), stat:tk(event.stat==='enemySkill'?'skill':event.stat),
        n:event.total, result:tk(event.passed?'checkPassed':'checkFailed'),
      }));
      if(event.kind==='skillLoss')data.log.push(tk('skillLoss',{n:event.n}));
      if(event.kind==='luckLoss')data.log.push(tk('luckLoss',{n:event.n}));
      if(event.kind==='enemyStaminaRecovered')data.log.push(tk('enemyStaminaRecovered',event));
      if(event.kind==='ferocityLoss')data.log.push(tk('ferocityLoss',{n:event.n}));
      if(event.kind==='presenceLoss')data.log.push(tk('presenceLoss',{n:event.n}));
      if(event.kind==='presenceGain')data.log.push(tk('presenceGain',{n:event.n}));
      if(event.kind==='guardedHit')data.log.push(tk('guardedHit',event));
      if(event.kind==='guardDispelled')data.log.push(tk('guardDispelled'));
      if(event.kind==='swordFavor')data.log.push(tk('swordFavorSpent',event));
      if(event.kind==='terror')data.log.push(tk('terror',event));
      if(event.kind==='healed')data.log.push(tk('drainHealing',event));
      if(event.kind==='plague')data.log.push(tk(event.n===6?'plagueCaught':'plagueAvoided',event));
      if(event.kind==='weaponBreak')data.log.push(tk('weaponBreak'));
      if(event.kind==='weaponDisenchanted')data.log.push(tk('weaponDisenchanted'));
      if(event.kind==='enemySkillGain')data.log.push(tk('enemySkillGain',event));
      if(event.kind==='entry')data.log.push(tk('entryResult',{n:event.damage,luck:event.luck,skillChange:event.skillChange??0}));
      if(event.kind==='weaponSwitched')data.log.push(tk('weaponSwitched',event));
      if(event.kind==='gearLost')data.log.push(tk('gearLost',event));
      if(event.kind==='doublesCheck')data.log.push(tk(event.success?'doublesSuccess':'doublesFailure',event));
      if(event.kind==='combatReference')data.log.push(tk('combatReference',{n:event.destination}));
      if(event.kind==='openingAttackModifier')data.log.push(tk('openingAttackModifier',event));
      if(event.kind==='openingWeapon')data.log.push(tk('openingWeapon',event));
      if(event.kind==='skillRecovery')data.log.push(tk('skillRecovery',event));
      if(event.kind==='sureLuck')data.log.push(tk('sureLuck',event));
      if(event.kind==='outcome')data.log.push(tk('status.'+event.status)+(event.destination?' '+tk('destination',{n:event.destination}):''));
      if(data.log.length>before){
        const tone=event.kind==='outcome'?(event.status==='win'?'success':event.status==='loss'?'danger':'accent')
          :event.kind==='damage'?(event.target==='player'?'danger':'success')
          :['skillLoss','ferocityLoss','presenceLoss','poisonDamage','poisonPoints','luckLoss','enemyStaminaRecovered','infectionGain','faithLoss','honourLoss','willLoss','weaponDisenchanted'].includes(event.kind)?'danger'
          :event.kind==='encounterCheck'?(event.passed?'success':'danger')
          :event.kind==='luck'?(event.lucky?'success':'danger'):'accent';
        data.logTones??=[];data.logTones.length=data.log.length;data.logTones[data.log.length-1]=tone;
      }
    }
  }
  function render(force=false){
    if(!el('overlay')?.classList.contains('active'))return;
    if(shownRun!==getRun()||Number(getBookId())!==definition.id){close();return;}
    const data=state.read();if(!data||!force&&data===rendered)return;rendered=data;
    const fight=data.fight,locked=active(fight),hero=data.character;
    if(editorRun!==shownRun){
      editorRun=shownRun;el('encounter').value=data.setup.section??'custom';
      editor.set(data.setup.opponents??startingOpponents(preset()));el('applyEntry').checked=data.setup.applyEntry??true;
    }
    for(const key of fields){el(key).value=hero?.[key]??'';el(key).disabled=locked;}
    if (profiles()) {
      el('profile').value = hero?.profile ?? profiles()[0].key;
      el('profile').disabled = locked;
    }
    for(const item of items().filter(item=>item.slot!=='weapon')){el('item-'+item.key).checked=Boolean(hero?.items[item.key]);el('item-'+item.key).disabled=locked;}
    el('weapon').value=items().find(item=>item.slot==='weapon'&&hero?.items[item.key])?.key??'none';el('weapon').disabled=locked;
    el('potion').value=hero?.potion??'skill';el('potion').disabled=locked;
    editor.fixCount(Boolean(preset() && !preset().adjustableOpponentCount));editor.lock(locked);el('encounter').disabled=locked;
    for(const key of ['saveCharacter','newCharacter'])el(key).disabled=locked;
    el('start').disabled=locked||!hero?.stamina;
    el('round').disabled=!locked||Boolean(fight?.pending);
    if (getSettings().openingActions) {
      const actions = combat.availableOpeningActions(fight);
      el('openingActions').hidden = !actions.length;
      el('openingActions').innerHTML = actions.map(action =>
        `<button type="button" class="bsim-action-btn" data-opening-action="${escape(action.key)}">${escape(action.label)}</button>`).join('');
    }
    if (getSettings().weaponSwitch) {
      const choices = combat.fightWeaponChoices(fight, items());
      el('weaponSwitch').hidden = !choices.length;
      el('weaponSwitch').innerHTML = choices.map(item =>
        `<button type="button" class="bsim-action-btn" data-weapon-switch="${escape(item.key)}">${escape(tk('switchWeapon',{weapon:item.label}))}</button>`).join('');
    }
    if (getSettings().wonRoundActions) {
      const action = combat.availableWonRoundAction(fight);
      el('wonRoundAction').hidden = !action;
      el('wonRoundAction').disabled = !action;
      el('wonRoundAction').textContent = action?.label ?? '';
    }
    if (getSettings().alternateAttack) {
      el('alternateAttack').hidden = !locked || !fight.config.alternateAttack;
      el('alternateAttack').textContent = fight?.config.alternateAttack?.label ?? '';
      el('alternateAttack').disabled = !combat.canUseAlternateAttack(fight);
    }
    if (getSettings().roundLuck) {
      el('roundLuck').hidden = !locked || !fight.config.roundHazard?.luckBonus;
      el('roundLuck').disabled = !combat.canSpendRoundLuck(fight);
    }
    if (getSettings().combatRules?.companionAttack) {
      el('sendCompanion').hidden = !locked || !fight.config.companionAttack;
      el('sendCompanion').disabled = !combat.canSendCombatCompanion(fight);
    }
    if(getSettings().bow) {
      el('shootBow').disabled=!combat.canShootBow(fight);
      el('shootBow').hidden=!(fight?.config.bow && !fight.round);
      el('round').textContent=tk(fight?.config.bow?.only?'endBowStage':'round');
    }
    if(getSettings().bowAlternative) {
      el('throwBowAlternative').hidden=!(locked && fight.config.bow?.alternativeItem && !fight.round);
      el('throwBowAlternative').disabled=!combat.canThrowBowAlternative(fight);
    }
    for(const key of ['acceptWound','useLuck'])el(key).disabled=!locked||!fight?.pending;
    if(!combat.canTestCombatLuck(hero) || fight?.pending?.guarded || fight?.pending?.allyWound)el('useLuck').disabled=true;
    if (getSettings().antidote) {
      el('useAntidote').hidden = !combat.canUseAntidote(fight);
      el('useAntidote').disabled = el('useAntidote').hidden;
    }
    if (getSettings().combatRules?.swordFavorDamage) {
      el('swordFavor').hidden = !combat.swordFavorDamage(fight);
      el('swordFavor').disabled = el('swordFavor').hidden;
    }
    el('escape').disabled=!combat.canEscape(fight);
    el('cancel').disabled=!locked;
    const provisionProfiles=getSettings().recoveryRules?.provisionProfiles;
    el('eat').disabled=locked||!hero?.stamina||!hero?.provisions||Boolean(provisionProfiles&&!provisionProfiles.includes(hero.profile));
    el('drink').disabled=locked||!hero?.stamina||!hero?.potionUses;
    el('testLuck').disabled=locked||!hero?.stamina;
    const projectile=items().find(item=>item.damage);
    el('projectile').hidden=!projectile || Boolean(projectile.sections && !projectile.sections.includes(fight?.config.section));
    el('projectile').disabled=!combat.canUseProjectile(fight,projectile);
    el('drink').hidden=Boolean(getSettings().hideStandardPotion);
    el('potionRow').hidden=Boolean(getSettings().hideStandardPotion);
    el('status').textContent=tk('status.'+(fight?.status??'ready'))+(fight?' · '+tk('roundNumber',{n:fight.round}):'');
    el('status').classList.remove('bsim-log-success','bsim-log-danger');
    decorateOutcome(el('status'),fight?.status);
    el('pending').textContent=fight?.pending?.allyWound
      ? tk('pending.ally', {name:fight.config.roundAlly.name, damage:fight.pending.damage})
      : fight?.pending?tk('pending.'+fight.pending.direction,combat.pendingWoundValues(fight)):'';
    el('destination').textContent=fight?.destination?tk('destination',{n:fight.destination}):'';
    el('opponents').innerHTML=(fight?.enemies??[]).map((enemy,index)=>{
      const name = enemy.displayName || enemy.name;
      const text = fight.config.disarmTargets
        ? tk('disarmProgress', {name, n:enemy.disarmWins ?? 0, max:fight.config.disarmTargets})
        : tk(fight.config.countCombat?'enemyCount':'enemyStamina',
          {name,n:fight.config.unwoundable?'–':enemy.stamina,max:fight.config.unwoundable?'–':enemy.initialStamina});
      return '<div>'+escape((index===fight.target&&locked?'› ':'')+text)+'</div>';
    }).join('');
    if (fight?.config.alternateCombatant) {
      const combatant = document.createElement('div');
      combatant.textContent = tk('allyStatus',{name:fight.config.alternateCombatant.label,n:fight.character.stamina});
      el('opponents').prepend(combatant);
    }
    if (fight?.config.duel || fight?.config.roundAllyDrain || fight?.config.roundAlly || fight?.allyHelped) {
      const ally = fight.config.duel ?? fight.config.roundAllyDrain ?? fight.config.roundAlly ?? fight.config.allySupport;
      const status = document.createElement('div');
      status.textContent=tk('allyStatus',{name:ally.name,n:hero.allyStamina});
      el('opponents').append(status);
    }
    if (fight?.config.trackedWoundDamageLabel) {
      const status = document.createElement('div');
      status.textContent = `${fight.config.trackedWoundDamageLabel} · ${fight.trackedWoundDamage ?? 0}`;
      el('opponents').append(status);
    }
    const choosesOpeningOrder = fight?.config.orderSelectable && !fight.round && !fight.bow?.shots;
    const targets = locked && (fight.config.simultaneous || choosesOpeningOrder) ? combat.activeFightOpponents(fight) : [];
    el('targetRow').hidden = !getSettings().targetSelection || targets.length < 2 || fight?.config.strikeAllOpponents;
    if (!el('targetRow').hidden) {
      el('target').innerHTML = targets.map(index => {
        const enemy = fight.enemies[index];
        return `<option value="${index}">${escape(enemy.displayName || enemy.name)}</option>`;
      }).join('');
      el('target').value = String(fight.target);
      el('target').disabled = Boolean(fight.pending || fight.roundSequence?.length);
    }
    if (getSettings().selectableReserve) {
      const reserves = locked ? combat.fightReserveChoices(fight) : [];
      el('reserveRow').hidden = !reserves.length;
      if (reserves.length) {
        el('reserve').innerHTML = reserves.map(index => {
          const enemy = fight.enemies[index];
          return `<option value="${index}">${escape(enemy.displayName || enemy.name)}</option>`;
        }).join('');
        el('reserve').value = String(reserves.includes(fight.reserve) ? fight.reserve : reserves.at(-1));
        el('reserve').disabled = Boolean(fight.pending || fight.roundSequence?.length);
      }
    }
    el('log').innerHTML=data.log.slice(-80).map((line,index)=>{
      const tone=data.logTones?.[Math.max(0,data.log.length-80)+index];
      return '<div class="bsim-log-'+(['success','danger','accent','muted'].includes(tone)?tone:'muted')+'">'+escape(line)+'</div>';
    }).join('');
    el('history').innerHTML=data.history.slice(-40).toReversed().map(row=>'<div>'+escape(row.enemy+': '+tk('status.'+row.outcome))+'</div>').join('');
    for(const [index,row] of data.history.slice(-40).toReversed().entries())decorateOutcome(el('history').children[index],row.outcome);
    notes();
  }
  function open(){
    if(Number(getBookId())!==definition.id||!getRun()){showAlert(t('battlesim.no_active_playthrough'));return;}
    shownRun=getRun();editorRun=null;
    if(!state.read()?.character)state.change(data=>{data.character=rollCharacter();});
    el('overlay').classList.add('active');render(true);el('close').focus();
  }
  function init(){
    if(el('overlay'))return;
    const hiddenFields = getSettings().hiddenCharacterFields ?? [];
    fields = [...baseFields.filter(key => !hiddenFields.includes(key) &&
      (key !== 'potionUses' || !getSettings().hideStandardPotion)), ...(getSettings().extraFields ?? [])];
    const overlay=document.createElement('div');overlay.id=ID+'-overlay';overlay.className='inv-overlay';
    overlay.innerHTML=`<div class="inv-modal bsim-modal bsim-compact-form" role="dialog" aria-modal="true" aria-labelledby="${ID}-heading"><div class="inv-modal-hdr"><span class="inv-modal-title" id="${ID}-heading">${escape(definition.title)}</span><button type="button" class="inv-close-btn" id="${ID}-close" aria-label="${escape(t('btn.close'))}">×</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left">
      <details open><summary>${escape(tk('character'))}</summary>${fields.map(field).join('')}<label class="inv-edit-row" id="${ID}-potionRow"><span>${escape(tk('potion'))}</span><select class="inv-edit-input" id="${ID}-potion">${['skill','strength','fortune'].map(key=>`<option value="${key}">${escape(tk('potion.'+key))}</option>`).join('')}</select></label>
      <label class="inv-edit-row"${getSettings().hideWeaponPicker?' hidden':''}><span>${escape(tk('weapon'))}</span><select class="inv-edit-input" id="${ID}-weapon"><option value="none">${escape(tk('ordinarySword'))}</option>${items().filter(item=>item.slot==='weapon').map(item=>`<option value="${escape(item.key)}">${escape(item.label)}</option>`).join('')}</select></label>
      ${items().filter(item=>item.slot!=='weapon').map(item=>`<label class="bsim-checkbox"><input type="checkbox" id="${ID}-item-${escape(item.key)}">${escape(item.label)}</label>`).join('')}<p class="bsim-note">${escape(tk('itemNote'))}</p><div class="bsim-btn-row">${button('saveCharacter')}${button('newCharacter')}</div></details>
      <label class="inv-edit-row"><span>${escape(tk('encounter'))}</span><select class="inv-edit-input" id="${ID}-encounter"><option value="custom">${escape(tk('custom'))}</option>${getRoster().map(entry=>`<option value="${escape(presetId(entry))}">${escape(entry.label)}</option>`).join('')}</select></label><div id="${ID}-editor"></div>
      <details><summary>${escape(tk('sourceRules'))}</summary><p class="bsim-note" id="${ID}-notes"></p></details><label class="bsim-checkbox" id="${ID}-applyEntryRow"><input type="checkbox" id="${ID}-applyEntry">${escape(tk('applyEntry'))}</label><div class="bsim-btn-row">${button('start')}${button('bypass')}${getSettings().combatRules?.chainBypassItem?button('bindEnemy'):''}</div>
      ${getSettings().showRequiredGear?`<p class="bsim-note" id="${ID}-equipmentNote" hidden>${escape(tk('missingGear'))}</p>`:''}
      <label class="inv-edit-row" id="${ID}-targetRow" hidden><span>${escape(tk('target'))}</span><select class="inv-edit-input" id="${ID}-target"></select></label>
      ${getSettings().selectableReserve ? `<label class="inv-edit-row" id="${ID}-reserveRow" hidden><span>${escape(tk('reserve'))}</span><select class="inv-edit-input" id="${ID}-reserve"></select></label>` : ''}
      <p class="bsim-note" id="${ID}-pending" role="status"></p>${getSettings().openingActions?`<div class="bsim-btn-row" id="${ID}-openingActions" hidden></div>`:''}<div class="bsim-btn-row">${getSettings().bow?button('shootBow'):''}${getSettings().bowAlternative?button('throwBowAlternative'):''}${button('round')}${getSettings().alternateAttack?button('alternateAttack'):''}${getSettings().roundLuck?button('roundLuck'):''}${button('acceptWound')}${button('useLuck')}${getSettings().antidote?button('useAntidote'):''}${getSettings().combatRules?.swordFavorDamage?button('swordFavor'):''}</div><div class="bsim-btn-row">${getSettings().combatRules?.companionAttack?button('sendCompanion'):''}${button('escape')}${button('projectile')}${button('cancel')}</div>
      ${getSettings().weaponSwitch || getSettings().wonRoundActions ? `<div class="bsim-btn-row">
        ${getSettings().weaponSwitch?`<span id="${ID}-weaponSwitch" hidden></span>`:''}
        ${getSettings().wonRoundActions?`<button type="button" class="bsim-action-btn" id="${ID}-wonRoundAction" hidden></button>`:''}
      </div>`:''}
      <div class="bsim-btn-row">${button('eat')}${button('drink')}${button('testLuck')}</div></div>
      <div class="bsim-col bsim-col-right"><p id="${ID}-status" role="status"></p><p id="${ID}-destination"></p><div id="${ID}-opponents"></div><h3 class="bsim-side-title">${escape(tk('log'))}</h3><div class="bsim-log" id="${ID}-log"></div><h3 class="bsim-side-title">${escape(tk('history'))}</h3><div class="bsim-history-list" id="${ID}-history"></div></div></div></div>`;
    if (profiles()?.length) {
      const row = document.createElement('label');
      row.className = 'inv-edit-row';
      const caption = document.createElement('span');
      caption.textContent = tk('profile');
      const select = document.createElement('select');
      select.id = ID+'-profile';
      select.className = 'inv-edit-input';
      for (const profile of profiles()) {
        const option = document.createElement('option');
        option.value = profile.key;
        option.textContent = profile.label;
        select.append(option);
      }
      row.append(caption, select);
      overlay.querySelector('summary').after(row);
    }
    document.body.append(overlay);
    editor=createOpponentEditor({document,id:ID,t,language:definition.language,
      fields:[{key:'skill',label:tk('skill'),max:10000},{key:'stamina',label:tk('stamina'),min:1,max:10000}],
      presets:getRoster().flatMap(entry=>entry.enemies.filter(enemy=>!enemy.unavailableStats?.length)),isStatUnavailable});
    el('editor').append(editor.element);
    const trigger=document.createElement('button');trigger.id=ID+'-btn';trigger.style.display='none';trigger.textContent=t('battlesim.title');getButtonRow().append(trigger);trigger.addEventListener('click',open);
    el('close').addEventListener('click',close);overlay.addEventListener('click',event=>{if(event.target===overlay)close();});
    overlay.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();close();}});
    el('encounter').addEventListener('change',()=>{if(active(state.read()?.fight))return;editor.set(startingOpponents(preset()));editor.fixCount(Boolean(preset() && !preset().adjustableOpponentCount));notes();saveSetup();});
    if (getSettings().fieldVisibility) el('profile')?.addEventListener('change', notes);
    for(const event of ['input','change'])editor.element.addEventListener(event,saveSetup);
    el('applyEntry').addEventListener('change',saveSetup);
    el('target').addEventListener('change',()=>change(data=>{
      data.fight = combat.selectFightTarget(data.fight, Number(el('target').value));
    }));
    if (getSettings().selectableReserve) {
      el('reserve').addEventListener('change',()=>change(data=>{
        data.fight = combat.selectFightReserve(data.fight, Number(el('reserve').value));
      }));
    }
    el('saveCharacter').addEventListener('click',()=>change(data=>{if(active(data.fight))return;data.character=readCharacter();data.fight=null;}));
    el('newCharacter').addEventListener('click',()=>confirm('resetConfirm',data=>{if(active(data.fight))return;data.character=rollCharacter();data.fight=null;}));
    el('start').addEventListener('click',()=>change(data=>{if(active(data.fight))return;data.setup=setup();report(data,combat.startFight(readCharacter(),preset(),{applyEntry:el('applyEntry').checked,opponents:editor.read(),items:items(),combatRules:getSettings().combatRules}));}));
    el('bypass').addEventListener('click',()=>confirm('bypassConfirm',data=>{
      const entry = preset();
      if(active(data.fight)||!entry?.bypass)return;
      data.setup=setup();
      const options={applyEntry:Boolean(entry.bypass.applyEntry && el('applyEntry').checked),
        opponents:editor.read(),items:items(),combatRules:getSettings().combatRules};
      const fight = combat.startFight(readCharacter(),entry,options);
      report(data,active(fight) ? combat.bypassFight(fight) : fight);
    }));
    if (getSettings().combatRules?.chainBypassItem) {
      el('bindEnemy').addEventListener('click',()=>confirm('bindConfirm',data=>{
        if(active(data.fight)||!preset())return;
        data.setup=setup();
        report(data,combat.bindFight(combat.startFight(readCharacter(),preset(),{applyEntry:false,opponents:editor.read(),combatRules:getSettings().combatRules})));
      }));
    }
    for (const item of items().filter(item=>item.slot!=='weapon')) el('item-'+item.key).addEventListener('change',notes);
    if (getSettings().showRequiredGear) el('weapon').addEventListener('change',notes);
    el('round').addEventListener('click',()=>change(data=>report(data,combat.roundFight(data.fight,items()))));
    if (getSettings().openingActions) {
      el('openingActions').addEventListener('click', event => {
        const action = event.target.closest('button[data-opening-action]');
        if (action) change(data => report(data, combat.useOpeningAction(data.fight, action.dataset.openingAction, undefined, items())));
      });
    }
    if (getSettings().weaponSwitch) {
      el('weaponSwitch').addEventListener('click', event => {
        const action = event.target.closest('button[data-weapon-switch]');
        if (action) change(data => report(data, combat.switchFightWeapon(data.fight, items(), action.dataset.weaponSwitch)));
      });
    }
    if (getSettings().wonRoundActions) {
      el('wonRoundAction').addEventListener('click',()=>change(data=>report(data,combat.useWonRoundAction(data.fight))));
    }
    if (getSettings().combatRules?.companionAttack) {
      el('sendCompanion').addEventListener('click',()=>change(data=>report(data,combat.sendCombatCompanion(data.fight))));
    }
    if(getSettings().alternateAttack)el('alternateAttack').addEventListener('click',()=>change(data=>
      report(data,combat.roundFight(data.fight,items(),undefined,{alternateAttack:true}))));
    if (getSettings().roundLuck) {
      el('roundLuck').addEventListener('click',()=>change(data=>report(data,
        combat.roundFight(data.fight,items(),undefined,{spendHazardLuck:true}))));
    }
    if(getSettings().bow)el('shootBow').addEventListener('click',()=>change(data=>report(data,combat.shootBow(data.fight))));
    if(getSettings().bowAlternative)el('throwBowAlternative').addEventListener('click',()=>change(data=>report(data,combat.throwBowAlternative(data.fight))));
    el('acceptWound').addEventListener('click',()=>change(data=>report(data,combat.resolveWound(data.fight))));
    el('useLuck').addEventListener('click',()=>change(data=>report(data,combat.resolveWound(data.fight,true))));
    if (getSettings().antidote) {
      el('useAntidote').addEventListener('click',()=>change(data=>report(data,combat.useAntidote(data.fight))));
    }
    if (getSettings().combatRules?.swordFavorDamage) {
      el('swordFavor').addEventListener('click',()=>change(data=>report(data,
        combat.resolveWound(data.fight,false,undefined,{useSwordFavor:true}))));
    }
    el('escape').addEventListener('click',()=>change(data=>report(data,combat.escapeFight(data.fight))));
    el('projectile').addEventListener('click',()=>change(data=>report(data,combat.useProjectile(data.fight,items().find(item=>item.damage)))));
    el('cancel').addEventListener('click',()=>confirm('cancelConfirm',data=>{if(active(data.fight))report(data,combat.cancelFight(data.fight));}));
    for(const [key,method] of [['eat','provision'],['drink','potion']])el(key).addEventListener('click',()=>change(data=>{if(active(data.fight))return;data.character=combat.recover(readCharacter(),method,getSettings().recoveryRules);data.fight=null;}));
    el('testLuck').addEventListener('click',()=>change(data=>{
      if(active(data.fight))return;
      const result=combat.testLuck(readCharacter());
      data.character=result.character;data.fight=null;
      data.log.push(result.sureLuck ? tk('sureLuck',{remaining:result.character.sureLuckUses})
        : tk('luckResult',{n:result.total,result:tk(result.lucky?'lucky':'unlucky')}));
    }));
    registerShortcut({button:trigger,overlay,open,close});
  }
  return {init,render,open,close,setVisible(value){if(el('btn'))el('btn').style.display=value?'':'none';if(!value){close();shownRun=null;}}};
}
