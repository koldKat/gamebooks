import { decorateOutcome, decorateHistory } from '../../outcome.js';
import { definition as originalEdition, fields as originalFields, stocks, flags as originalFlags, settings as originalSettings, spells as originalSpells, items } from './definition.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { createGrailOpponentSetup } from '../../engines/grailquest/setup.js';
import { currentPlaythrough, currentBookId, saveState } from "../../run-context.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { showAlert, showConfirm } from "../../../ui-helpers/confirm.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { legionCatalog, LEGION_EQUIPMENT } from "../../engines/grailquest/legion-of-the-dead-roster.js";
import * as rules from "../../engines/grailquest/legion-of-the-dead.js";

export function connectLegionPanel(definition, catalog) {
  const ID = definition.stateKey;
  const legacy = !definition.combatOnly;
  const fields = legacy ? originalFields : ['maxLife','life','armour','dreamArmour','flattenedFights','creeperFights'];
  const flags = legacy ? originalFlags : [...originalFlags.filter(key => key !== 'deathOde'), 'fingerLost','blind','coldSections','redSections'];
  const settings = legacy ? originalSettings : originalSettings.filter(key => key !== 'indoors');
  const spells = legacy ? originalSpells : originalSpells.filter(key => !['pin','plop','pid','pil'].includes(key));
  const equipment = legacy ? LEGION_EQUIPMENT : [];
  const companionKeys = ['skeleton','orangutiger','dragon'];
  const selectableEncounters = () => legacy ? catalog.encounters : [...catalog.encounters, ...catalog.dreams];
  let customSetup;

  const simulatorContext = () => ({
    customSetup, definition, catalog, ID, LEGION_DREAMS: catalog.dreams, LEGION_ENCOUNTERS: catalog.encounters,
    action, currentBookId, currentPlaythrough, data, label, p, record, renderSim533,
    report, rules, saveState, showAlert, showConfirm, start, t, tk,
  });
  const { data } = createState(simulatorContext);
  const { label, record, report, action, confirm, start, dream } = createCombat(simulatorContext);

  const tk = (key, params) => t(`${definition.i18nPrefix}.${key}`, params);
  const el = key => document.getElementById(`${ID}-${key}`);

  const p = d => d.fight?.player ?? d.player;
  const active = d => d?.fight?.status === 'fighting';

  function close() { el('overlay')?.classList.remove('active'); }
  function open() {
    if (!data()) { showAlert(t('battlesim.no_active_playthrough')); return; }
    renderSim533(); el('overlay').classList.add('active');
  }

  function renderSim533() {
    if (!el('overlay')) return;
    const d = data(); if (!d) { close(); return; }
    customSetup?.render();
    const player = p(d), f = d.fight, fighting = active(d);
    for (const key of [...fields,...stocks]) {
      if (document.activeElement !== el(key)) el(key).value = player[key];
      el(key).disabled = fighting;
    }
    for (const key of flags) { el(key).checked = !!player[key]; el(key).disabled = fighting; }
    for (const key of settings) el('option-'+key).disabled = fighting;
    for (const key of equipment) {
      el('gear-'+key).checked = player.equipment.includes(key);
      el('gear-'+key).disabled = fighting;
    }
    if (!legacy) {
      el('teaMode').value = player.teaMode || 'dice';
      el('teaMode').disabled = fighting;
    }
    el('weapon').value = player.weapon; el('weapon').disabled = fighting;
    const selected = el('target').value, targets = f ? rules.legionTargets(f) : [];
    el('target').innerHTML = targets.map(({index,foe}) => `<option value="${index}">${escapeHtml(tk('target_label',{enemy:foe.name,life:foe.life}))}</option>`).join('');
    if (targets.some(row => String(row.index) === selected)) el('target').value = selected;
    const target = Number(el('target').value);
    el('target').disabled = !fighting;
    el('defender').value = f?.enemyTargets[target] ?? 'player';
    el('defender').disabled = !fighting;
    for (const key of companionKeys) {
      el('defender').querySelector(`option[value="${key}"]`).disabled = !(f?.allies[key]?.life > 5);
      const ally = fighting ? f.allies[key] : player.companions[key];
      el('ally-'+key).value = ally?.life ?? 0;
      el('ally-'+key).disabled = fighting || !ally;
      if (!legacy) {
        el('companion-'+key).checked = !!ally;
        el('companion-'+key).disabled = fighting;
      }
    }
    const spec = selectableEncounters().find(row => String(row.id) === el('encounter').value);
    el('enemyLife-row').hidden = !spec?.manualLife;
    el('enemyLife').disabled = fighting;
    el('enemyCount-row').hidden = typeof spec?.count !== 'string';
    el('enemyCount').disabled = fighting;
    el('status').textContent = !f ? tk('pick') : tk(f.status)+(fighting ? ' · '+tk(f.first ? 'round':'tie',{round:f.round}) : '');
    el('roll').disabled = !fighting || !f.first;
    el('initiative').hidden = !fighting || !!f.first;
    el('friendly').disabled = !fighting || f.round > 0 || !!f.spec.noFriendly || !!f.spec.contest;
    el('use_collar').disabled = !fighting || f.round > 0 || !player.collar || !!f.collarAttempted;
    el('bat').disabled = !fighting || !f.bat && player.ringUses < 1;
    el('use_bolt').disabled = !fighting || player.bolts < 1 || f.stunTurns > 0;
    el('use_fireball').disabled = !fighting || player.fireballs < 1 || f.stunTurns > 0;
    const spell = el('spell').value;
    el('cast').disabled = player.life <= 0 || fighting && f.stunTurns > 0
      || (player.spells[spell] ?? 0) >= (spell === 'invisibility' ? 1 : 3)
      || ['firefinger','fireball'].includes(spell) && !!player.spells[spell+'Ready']
      || ['panic','pow','pill','pad','repeater'].includes(spell) && !fighting
      || spell === 'invisibility' && (!fighting || !f.options.invisibilityAllowed)
      || spell === 'plop' && (!player.currentSection || player.spells.plopSection === player.currentSection);
    for (const key of legacy ? ['acquire','new_character','sleep'] : []) el(key).disabled = fighting || key !== 'new_character' && player.life <= 0;
    for (const kind of ['cube','water','brandy','tea']) el('heal_'+kind).disabled = fighting || player.life <= 0 || player[kind+'Uses'] < 1;
    if (legacy) {
      el('dream').hidden = d.pendingDream === null || d.pendingDream === undefined;
      el('dream').disabled = fighting;
    }
    el('use_amulet').disabled = player.life <= 0 || player.amuletUses < 1;
    el('use_wand').disabled = player.life <= 0 || !player.wandWord || player.wandUses < 1;
    el('use_sunstone').disabled = player.life <= 0 || !player.sunstone;
    el('log').innerHTML = d.log.slice(-100).reverse().map(row => {
      const tone = ['danger', 'success', 'accent'].includes(row?.tone) ? ` class="bsim-log-${row.tone}"` : '';
      return `<div${tone}>${escapeHtml(row?.text ?? row)}</div>`;
    }).join('');
    el('history').innerHTML = d.history.slice(-50).reverse().map(row => `<div class="bsim-history-row">${escapeHtml(row.enemy)}: ${escapeHtml(tk(row.outcome))}</div>`).join('');
    decorateOutcome(el('status'), f?.status);
    decorateHistory(el('history'), d.history.slice(-50).reverse());
  }
  function setSim533Visible(visible) {
    if (el('btn')) el('btn').style.display = visible ? '' : 'none';
    if (!visible) close();
  }
  function initSim533() {
    if (el('overlay')) return;
    const input = key => `<label id="${ID}-${key}-row" class="inv-edit-row"><span class="inv-edit-label bsim-stat-label">${tk(key)}</span><input id="${ID}-${key}" class="inv-edit-input inv-qty-input" type="number" min="0" step="any"></label>`;
    const button = key => `<button id="${ID}-${key}" class="inv-add-btn">${tk(key)}</button>`;
    const check = (key,prefix='') => `<label class="inv-edit-row"><input id="${ID}-${prefix}${key}" type="checkbox">${tk(key)}</label>`;
    const select = (key,values) => `<label class="inv-edit-row">${tk(key)}<select id="${ID}-${key}" class="inv-edit-input">${values.map(value => `<option value="${value}">${tk(value)}</option>`).join('')}</select></label>`;
    const overlay = document.createElement('div'); overlay.id = `${ID}-overlay`; overlay.className = 'inv-overlay';
    overlay.innerHTML = `<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title">${tk('title')}</span><button id="${ID}-close" class="inv-close-btn" aria-label="${t('btn.close')}">&times;</button></div>
      <div class="bsim-body"><div class="bsim-col bsim-col-left"><div class="bsim-side"><div class="bsim-side-title">${tk('character')}</div>${fields.map(input).join('')}${select('weapon',['ej','unarmed','leek'])}${legacy ? button('new_character') : ''}
      <details><summary>${tk('supplies')}</summary>${stocks.map(input).join('')}${flags.map(key => check(key)).join('')}${legacy ? select('item',items) + button('acquire') : select('teaMode',['dice','full'])}${companionKeys.map(key => (legacy ? '' : check(key, 'companion-')) + input('ally-'+key)).join('')}</details>
      ${legacy ? `<details><summary>${tk('equipment')}</summary>${equipment.map(key => `<label class="inv-edit-row"><input id="${ID}-gear-${key}" type="checkbox">${escapeHtml(tk('gear.'+key))}</label>`).join('')}</details>` : ''}</div>
      <div class="bsim-side"><label class="inv-edit-row">${tk('encounter')}<select id="${ID}-encounter" class="inv-edit-input">${selectableEncounters().map(spec => `<option value="${spec.id}">${escapeHtml(label(spec.id))}</option>`).join('')}</select></label>
      <details><summary>${tk('settings')}</summary>${settings.map(key => check(key,'option-')).join('')}${input('enemyCount')}${input('enemyLife')}</details>${button('start')}<div id="${ID}-status" class="bsim-status"></div>
      <label class="inv-edit-row">${tk('target')}<select id="${ID}-target" class="inv-edit-input"></select></label>${select('defender',['player','skeleton','orangutiger','dragon'])}
      <div class="bsim-btn-row">${['initiative','roll','friendly','use_collar','bat'].map(button).join('')}</div>
      <details><summary>${tk('spell')}</summary>${select('spell',spells)}<div class="bsim-btn-row">${['cast','use_bolt','use_fireball'].map(button).join('')}</div></details>
      <details><summary>${tk('artifacts')}</summary>${select('amulet',legacy ? ['heal','damage','gold','adjust_roll','extra_friendly','knockout'] : ['heal','damage','adjust_roll','extra_friendly','knockout'])}${button('use_amulet')}${select('wand',legacy ? ['gold','blue','red','green','silver'] : ['gold','blue','red','green'])}${button('use_wand')}${legacy ? select('sunstone_use',['sell','permanent_life','destroy']) : ''}${button('use_sunstone')}</details>
      <div class="bsim-btn-row">${['heal_cube','heal_water','heal_brandy','heal_tea', ...(legacy ? ['sleep','dream'] : [])].map(button).join('')}</div></div><p>${tk('note')}</p><p>${tk('manual')}</p></div>
      <div class="bsim-col bsim-col-right"><details class="bsim-history"><summary>${tk('history')}</summary><div id="${ID}-history" class="bsim-history-list"></div></details><div id="${ID}-log" class="bsim-log"></div></div></div></div>`;
    document.body.appendChild(overlay);
    customSetup = createGrailOpponentSetup({document, id: ID, t, tk, encounters: selectableEncounters(), language: definition.language,
      getRun: currentPlaythrough, getData: data});
    const btn = document.createElement('button'); btn.id = `${ID}-btn`; btn.innerHTML = shortcutLabel(t('battlesim.title')); btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn); btn.addEventListener('click',open); el('close').addEventListener('click',close);
    let backdrop = false;
    overlay.addEventListener('mousedown',event => { backdrop = event.target === overlay; });
    overlay.addEventListener('click',event => { if (event.target === overlay && backdrop) close(); });
    registerPanelShortcut('KeyS',{getButton:() => btn,getOverlay:() => overlay,
      otherOverlayIds:ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${ID}-overlay`),open,close});
    for (const key of ['encounter','target','spell']) el(key).addEventListener('change',renderSim533);
    for (const key of [...fields,...stocks]) el(key).addEventListener('change',() => action(d => {
      if (active(d)) return;
      const value = Number(el(key).value), player = p(d);
      if (!Number.isFinite(value) || value < 0 || key === 'life' && value > player.maxLife
        || key === 'maxLife' && value < player.life || [...stocks,'permanent','experience','gold','flattenedFights','creeperFights'].includes(key) && !Number.isSafeInteger(value)) throw new RangeError('Invalid character');
      player[key] = value;
    }));
    for (const key of flags) el(key).addEventListener('change',() => action(d => {
      if (active(d)) return;
      const checked = el(key).checked;
      p(d)[key] = !legacy && ['coldSections','redSections'].includes(key) ? Number(checked) : checked;
    }));
    for (const key of equipment) el('gear-'+key).addEventListener('change',() => action(d => {
      if (!active(d) && !rules.legionEquipment(p(d),equipment.filter(item => el('gear-'+item).checked))) throw new RangeError('Choose at most six');
    }));
    el('weapon').addEventListener('change',() => action(d => { if (!active(d) && !rules.legionEquip(p(d),el('weapon').value)) throw new RangeError('Unavailable weapon'); }));
    for (const key of companionKeys) el('ally-'+key).addEventListener('change',() => action(d => {
      const ally = p(d).companions[key], value = Number(el('ally-'+key).value);
      if (active(d) || !ally) return;
      if (!Number.isFinite(value) || value < 0 || value > catalog.companions[key].life) throw new RangeError('Invalid companion');
      ally.life = value;
    }));
    if (legacy) {
      el('acquire').addEventListener('click',() => action(d => { if (!active(d)) report(d,rules.legionTakeItem(p(d),el('item').value),'acquire'); }));
      el('new_character').addEventListener('click',() => confirm(tk('new_confirm'),d => {
        if (active(d)) return;
        const player = p(d);
        if (player.maxLife === 0) Object.assign(player,rules.initialLegionLife(player.permanent));
        else rules.legionReincarnate(player);
        d.player = player; d.fight = null; d.pendingDream = null;
        const section = currentPlaythrough().path?.at(-1); if (section) rules.legionVisit(player,section);
      }));
    } else {
      el('teaMode').addEventListener('change', () => action(d => { if (!active(d)) p(d).teaMode = el('teaMode').value; }));
      for (const key of companionKeys) el('companion-'+key).addEventListener('change', () => action(d => {
        if (active(d)) return;
        const allies = p(d).companions;
        if (el('companion-'+key).checked) allies[key] = { ...catalog.companions[key] };
        else delete allies[key];
      }));
    }
    el('start').addEventListener('click',() => {
      const value = el('encounter').value, id = /^\d+$/.test(value) ? Number(value) : value;
      const options = Object.fromEntries(settings.map(key => [key,el('option-'+key).checked]));
      for (const key of ['enemyCount','enemyLife']) if (el(key).value !== '') options[key] = Number(el(key).value);
      const apply = d => start(d,id,options);
      if (active(data())) confirm(tk('replace_fight'),apply); else action(apply);
    });
    const combat = (key,apply) => el(key).addEventListener('click',() => action(d => { if (active(d)) report(d,apply(d.fight,Number(el('target').value)),key); }));
    combat('roll',rules.legionRound); combat('initiative',f => rules.legionInitiative(f));
    combat('friendly',f => rules.legionFriendly(f)); combat('use_collar',f => rules.legionCollar(f));
    combat('bat',f => ({success:rules.legionBat(f)}));
    combat('use_bolt',(f,index) => rules.legionProjectile(f,'bolt',index));
    combat('use_fireball',(f,index) => rules.legionProjectile(f,'fireball',index));
    el('defender').addEventListener('change',() => action(d => { if (active(d)) rules.legionAssignEnemy(d.fight,Number(el('target').value),el('defender').value); }));
    el('cast').addEventListener('click',() => action(d => report(d,rules.legionCast(p(d),el('spell').value,Math.random,active(d) ? d.fight : null,Number(el('target').value)),el('spell').value)));
    el('use_amulet').addEventListener('click',() => action(d => {
      const value = el('amulet').value, use = {adjust_roll:'roll',extra_friendly:'friendly'}[value] ?? value;
      report(d,rules.legionAmulet(p(d),use,Math.random,active(d) ? d.fight : null),'use_amulet');
    }));
    el('use_wand').addEventListener('click',() => action(d => report(d,rules.legionWand(p(d),el('wand').value,active(d) ? d.fight : null),'use_wand')));
    el('use_sunstone').addEventListener('click',() => confirm(tk('sunstone_confirm'),d => {
      const use = {sell:'gold',permanent_life:'life',destroy:'destroy'}[legacy ? el('sunstone_use').value : 'destroy'];
      report(d,rules.legionSunstone(p(d),use,active(d) ? d.fight : null),'use_sunstone');
    }));
    for (const kind of ['cube','water','brandy','tea']) el('heal_'+kind).addEventListener('click',() => action(d => report(d,rules.legionHeal(p(d),kind,Math.random,active(d)),'heal_'+kind)));
    if (legacy) {
      el('sleep').addEventListener('click',() => action(d => {
        if (active(d)) return;
        const result = rules.legionSleep(p(d)); if (!result) return;
        report(d,result,'sleep'); d.pendingDream = result.dream ?? null;
      }));
      el('dream').addEventListener('click',() => action(d => {
        if (!active(d) && d.pendingDream !== null && d.pendingDream !== undefined)
          dream(d,d.pendingDream || 2+Math.floor(Math.random()*6)+Math.floor(Math.random()*6));
      }));
    }
  }
  return { init: initSim533, render: renderSim533, setVisible: setSim533Visible };
}

export const { init, render, setVisible } = connectLegionPanel(originalEdition, legionCatalog);
export { init as initSim533, render as renderSim533, setVisible as setSim533Visible };
