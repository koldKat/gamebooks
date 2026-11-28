// Assemble character forms and autocomplete-backed editable encounter opponents.
import {createOpponentEditor} from '../../opponents.js';
import {createD20ActorForm} from './actor-form.js';
import {startD20Fight} from './core.js';

export function createD20Setup(parent, ui, {id, t, getEncounters, getOpponents, getCompanions, getRules}) {
  const itemSpells = getRules()?.spellSource === 'items';
  const player = createD20ActorForm(parent, ui, {
    name:ui.tr('player'), title:'player', itemSpells, showLevel:Boolean(getRules()?.actionAllowance),
    showAbilityScores:Boolean(getRules()?.showAbilityScores),
  });
  const allies = [], allyArea = ui.group(parent, 'companions');
  const allyKeys = getRules()?.companionKeys ?? [];
  const allyProfiles = getCompanions().filter(row => allyKeys.includes(row.key));
  const allyPreset = allyProfiles.length ? ui.field(allyArea, 'companionPreset', {
    entries:[['', ui.tr('customCompanion')], ...allyProfiles.map(row => [row.key,row.name])],
  }) : null;
  function addAlly(actor, printed = false) {
    if (allies.length >= 5) throw new RangeError(ui.tr('invalid'));
    const form = createD20ActorForm(allyArea, ui, {name:ui.tr('companion'), title:'companion', open:false,itemSpells,
      showAbilityScores:Boolean(getRules()?.showAbilityScores)});
    const item = {form, printed}; allies.push(item);
    ui.button(form.root, 'remove', () => { allies.splice(allies.indexOf(item), 1); form.root.remove(); add.disabled = false; });
    if (actor) form.fill(actor);
    if (printed) form.showAttackFields(false);
    add.disabled = allies.length >= 5;
  }
  const add = ui.button(allyArea, 'addCompanion', () => {
    const profile = allyProfiles.find(row => row.key === allyPreset?.value);
    addAlly(profile, Boolean(profile));
  });
  const preset = ui.field(parent, 'preset', {entries:[['',ui.tr('custom')], ...getEncounters().map(row => [row.key,row.name])]});
  const encounterNotes = getEncounters().some(row => row.combatNotes) ? ui.text(parent, '') : null;
  const secondPlayer = getRules()?.secondPlayerSetup ? ui.checkbox(parent, 'secondPlayer') : null;
  const partySize = getRules()?.partyConversions
    ? ui.field(parent, 'partySize', {entries:['1','2','3','4'].map(size => [size, size])}) : null;
  const pendingAllies = getRules()?.showPresetCompanions ? ui.text(parent, '') : null;
  const custom = createD20ActorForm(parent, ui, {name:ui.tr('opponent'), title:'customStats', open:false, hideBasics:true});
  const editable = row => ({...structuredClone(row), displayName:row.name, bonus:row.attacks?.[0]?.bonus ?? 0, count:row.count ?? 1});
  const editor = createOpponentEditor({document:ui.document, id, t, presets:getOpponents().map(editable), fields:[
    {key:'hp',label:ui.tr('enemyHp'),min:1}, {key:'ac',label:ui.tr('ac'),min:0,max:1000},
    {key:'bonus',label:ui.tr('enemyBonus'),min:-1000,max:1000}, {key:'count',label:ui.tr('count'),min:1,max:30},
  ]}); parent.append(editor.element);
  const failedSave = ui.checkbox(parent, 'failedSave'), ready = ui.checkbox(parent, 'readiedAttack', true);
  const surprised = getRules()?.initiative === 'party-first' ? ui.checkbox(parent, 'protagonistSurprised') : null;
  const priorDamage = ui.field(parent, 'priorEnemyDamage', {type:'number', value:0});
  const priorCorrosion = ui.checkbox(parent, 'corrosionAlreadyResolved');
  const delayedAllies = getEncounters().some(row => row.options?.conditionalArrivals)
    ? ui.checkbox(parent, 'conditionalArrivals') : null;
  const summoningToken = getEncounters().some(row => row.options?.recurringEnemies)
    ? ui.checkbox(parent, 'summoningToken') : null;
  const hasEntryOpenings = getEncounters().some(row => row.options?.entryOpenings);
  const sourceEntry = hasEntryOpenings ? ui.field(parent, 'sourceEntry', {entries:[]}) : null;
  const resolved = hasEntryOpenings ? ui.checkbox(parent, 'sourceOpeningResolved') : null;
  const syncOpening = () => {
    if (resolved) resolved.closest('label').hidden = !sourceEntry.value;
  };
  sourceEntry?.addEventListener('change', () => { resolved.checked = false; syncOpening(); });
  function useProfiles(entry) {
    return entry?.partyProfiles?.[partySize?.value] ?? entry?.profiles;
  }
  function choose() {
    const entry = getEncounters().find(row => row.key === preset.value);
    if (partySize) {
      partySize.closest('label').hidden = !Object.keys(entry?.partyProfiles ?? {}).length;
      for (const option of partySize.options) option.disabled = option.value !== '1' && !entry?.partyProfiles?.[option.value];
      if (partySize.selectedOptions[0]?.disabled) partySize.value = '1';
    }
    if (encounterNotes) {
      encounterNotes.textContent = entry?.combatNotes ?? '';
      encounterNotes.hidden = !entry?.combatNotes;
    }
    player.root.hidden = Boolean(entry?.playerProfile);
    allyArea.hidden = Boolean(entry?.options?.noCompanions || entry?.playerProfile);
    if (secondPlayer) {
      secondPlayer.closest('label').hidden = allyArea.hidden;
      if (allyArea.hidden) secondPlayer.checked = false;
    }
    if (pendingAllies) {
      const names = entry?.companions?.map(actor => actor.name) ?? [];
      pendingAllies.hidden = !names.length;
      pendingAllies.textContent = names.length ? ui.tr('starterCompanions') + ': ' + names.join(', ') : '';
    }
    if (allyPreset) {
      for (const option of allyPreset.options) option.disabled = entry?.options?.excludeAllies?.includes(option.value) ?? false;
      if (allyPreset.selectedOptions[0]?.disabled) allyPreset.value = '';
    }
    editor.set(entry ? useProfiles(entry).map(editable) : [{displayName:'',hp:null,ac:null,bonus:0,count:1}]);
    editor.fixCount(Boolean(entry)); custom.root.hidden = Boolean(entry); custom.root.open = !entry;
    failedSave.closest('label').hidden = !(entry?.options?.enemyOpeningAttackIfFailedDexteritySave ||
      entry?.options?.openingDisadvantageOnFailedDexteritySave);
    ready.closest('label').hidden = !entry?.options?.readyAttack;
    failedSave.checked = false; ready.checked = true;
    if (surprised) {
      surprised.checked = entry?.options?.protagonistSurprised === true;
      surprised.disabled = surprised.checked;
    }
    priorDamage.closest('label').hidden = !entry?.options?.previousDamageEntryRequired;
    priorCorrosion.closest('label').hidden = priorDamage.closest('label').hidden || entry?.options?.previousCorrosionEntryRequired === false;
    priorDamage.value = 0; priorCorrosion.checked = false;
    if (delayedAllies) {
      delayedAllies.closest('label').hidden = !entry?.options?.conditionalArrivals;
      delayedAllies.checked = false;
    }
    if (summoningToken) {
      summoningToken.closest('label').hidden = !entry?.options?.recurringEnemies;
      summoningToken.checked = false;
    }
    if (sourceEntry) {
      const previous = sourceEntry.value;
      sourceEntry.replaceChildren();
      const openings = Object.entries(entry?.options?.entryOpenings ?? {});
      sourceEntry.closest('label').hidden = !openings.length;
      for (const [id,label] of [['',ui.tr('standardOpening')], ...openings.map(([id,value])=>[id,value.label])]) {
        const option = ui.document.createElement('option');
        option.value = id; option.textContent = label; sourceEntry.append(option);
      }
      if (openings.some(([id])=>id === previous)) sourceEntry.value = previous;
      else resolved.checked = false;
      syncOpening();
    }
    editor.element.querySelectorAll('[data-stat="count"]').forEach(input => { input.disabled = Boolean(entry); });
  }
  preset.addEventListener('change', choose);
  partySize?.addEventListener('change', choose);
  choose();
  function read() {
    const template = getEncounters().find(row => row.key === preset.value);
    let fallback;
    const profiles = editor.read().map((row, index) => {
      const known = template || getOpponents().some(value => value.key === row.key);
      const source = known && row.attacks?.length ? structuredClone(row) : structuredClone(fallback ??= custom.read({
        name:row.displayName, hp:Number(row.hp), maxHp:Number(row.hp), ac:Number(row.ac), bonus:Number(row.bonus)}));
      source.name = row.displayName; source.hp = source.maxHp = source.baseMaxHp = Number(row.hp); source.ac = Number(row.ac);
      source.count = template ? useProfiles(template)[index].count ?? 1 : Number(row.count);
      if (!source.attacks[0].kind || source.attacks[0].kind === 'attack') source.attacks[0].bonus = Number(row.bonus);
      return source;
    });
    const opponent = {...template, name:template?.name ?? profiles.map(row => row.name).join(' / '), profiles,
      contextRules:getRules(), options:template?.options ?? {}};
    if (partySize && template) {
      opponent.partySize = Number(partySize.value);
      delete opponent.partyProfiles;
    }
    const fighters = allyArea.hidden ? [] : allies.map(item => item.form.read({}, {preserveAttacks:item.printed}));
    for (const companion of template?.companions ?? []) {
      if (!fighters.some(actor => actor.key === companion.key)) fighters.push({...companion,presetCompanion:true});
    }
    return startD20Fight(template?.playerProfile ?? player.read(), opponent, fighters,
      {failedDexteritySave:failedSave.checked, readiedAttack:ready.checked, protagonistSurprised:surprised?.checked,
        secondPlayer:secondPlayer?.checked, priorEnemyDamage:ui.number(priorDamage),
        corrosionAlreadyResolved:priorCorrosion.checked, conditionalArrivals:delayedAllies?.checked,
        hasSummoningToken:summoningToken?.checked, sourceEntry:sourceEntry?.value,
        sourceOpeningResolved:resolved?.checked});
  }
  function fill(state) {
    player.fill(state.opponent?.playerProfile ? null : state.player);
    for (const item of allies) item.form.root.remove(); allies.length = 0;
    for (const actor of state.fight?.companions ?? []) {
      if (!actor.presetCompanion) addAlly(actor, allyKeys.includes(actor.key));
    }
    preset.value = getEncounters().find(row => row.key === state.opponent?.key)?.key ?? '';
    if (partySize) partySize.value = String(state.opponent?.partySize ?? 1);
    choose();
    if (surprised && state.fight) surprised.checked = state.fight.protagonistSurprised === true;
    if (secondPlayer) secondPlayer.checked = state.fight?.secondPlayer === true;
    if (sourceEntry) {
      sourceEntry.value = state.fight?.sourceEntry ?? '';
      resolved.checked = state.fight?.sourceOpeningResolved === true;
      syncOpening();
    }
    if (delayedAllies) delayedAllies.checked = Boolean(state.opponent?.options?.conditionalArrivals
      && state.fight?.groups.some(actor => actor.key === state.opponent.options.conditionalArrivals.profile?.key));
    if (summoningToken) summoningToken.checked = state.fight?.hasSummoningToken === true;
    if (state.opponent?.profiles) editor.set(state.opponent.profiles.map(editable));
    if (!preset.value) custom.fill(state.opponent?.profiles?.[0]);
  }
  function lock(value) {
    player.lock(value); custom.lock(value); for (const item of allies) item.form.lock(value);
    preset.disabled = failedSave.disabled = ready.disabled = value; add.disabled = value || allies.length >= 5;
    if (allyPreset) allyPreset.disabled = value;
    if (secondPlayer) secondPlayer.disabled = value;
    if (partySize) partySize.disabled = value;
    for (const field of [sourceEntry,resolved,delayedAllies,summoningToken]) if (field) field.disabled = value;
    if (surprised) {
      const presetSurprise = getEncounters().find(row => row.key === preset.value)?.options?.protagonistSurprised === true;
      surprised.disabled = value || presetSurprise;
    }
    priorDamage.disabled = priorCorrosion.disabled = value;
    editor.lock(value); editor.fixCount(Boolean(preset.value));
    editor.element.querySelectorAll('[data-stat="count"]').forEach(input => { input.disabled = value || Boolean(preset.value); });
  }
  return {read, fill, lock};
}
