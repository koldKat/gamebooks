import { decorateOutcome, decorateHistory } from '../../outcome.js';
import { createDemonOpponentSetup } from '../../engines/demonspawn/setup.js';
import { actions, definition, toggles } from "./definition.js";
import { createState } from "./state.js";
import { createCombat } from "./combat.js";
import { currentPlaythrough, currentBookId, saveState } from "../../run-context.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { showAlert, showConfirm } from "../../../ui-helpers/confirm.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { FIRE_WOLF_ATTRIBUTES, FIRE_WOLF_WEAPONS } from "../.././engines/demonspawn/fire-wolf.js";
import { originalAncientEvilCatalog } from "../.././engines/demonspawn/ancient-evil-roster.js";
import { createAncientEvilFight, rollAncientEvilCharacter, ancientEvilEnemyActive, checkAncientEvilFight,
  determineAncientEvilInitiative, rollAncientEvilAttack, resolveAncientEvilDeathLuck,
  endAncientEvilGroupRound, applyAncientEvilDamage, castAncientEvilSpell,
  ancientEvilCastAvailability, checkAncientEvilSerpent, finishAncientEvilFight,
  useAncientEvilRuby, tradeAncientEvilLifeForPower, ANCIENT_EVIL_SPELL_COSTS } from "../.././engines/demonspawn/ancient-evil.js";

export function connectAncientEvilPanel(edition, catalog) {
  const { id: bookId, stateKey: ID } = edition;
  let customSetup;

  // BEGIN SIMULATOR WIRING
  const simulatorContext = () => ({
    ID, bookId, catalog, edition, customSetup, currentBookId, currentPlaythrough, saveState,
    active, character, data, el, number, renderSim537, showAlert, tk,
    append, store, createAncientEvilFight, prepareAncientEvilEncounter: catalog.prepareEncounter,
    applyAncientEvilDamage, checkAncientEvilSerpent, determineAncientEvilInitiative,
    endAncientEvilGroupRound, finishAncientEvilFight, resolveAncientEvilDeathLuck,
    result, rollAncientEvilAttack, rollAncientEvilCharacter,
  });
  const { data } = createState(simulatorContext);
  const { append, store, result, start, act } = createCombat(simulatorContext);
  // END SIMULATOR WIRING

  const tk = (key, params) => t(`${edition.i18nPrefix}.${key}`, params);
  const el = key => document.getElementById(`${ID}-${key}`);
  const fields = [...FIRE_WOLF_ATTRIBUTES, 'skill', 'lifePoints', 'maxLife', 'power', 'maxPower'];

  const number = key => el(key).value.trim() === '' ? undefined : Number(el(key).value);

  const character = d => d.fight?.player ?? d.player;
  const active = d => Boolean(d.fight && !d.fight.outcome);
  function close() { el('overlay')?.classList.remove('active'); }
  function open() {
    if (!data()) { showAlert(t('battlesim.no_active_playthrough')); return; }
    renderSim537(); el('overlay').classList.add('active');
  }

  const field = key => `<label class="inv-edit-row"><span class="inv-edit-label bsim-stat-label">${tk(key)}</span><input id="${ID}-${key}" class="inv-edit-input inv-qty-input" type="number" min="0" step="0.5"></label>`;
  const button = key => `<button id="${ID}-${key}" class="inv-add-btn">${tk(key)}</button>`;
  const toggle = key => `<label class="inv-edit-row"><input id="${ID}-${key}" type="checkbox">${tk(key)}</label>`;

  function renderSim537() {
    if (!el('overlay')) return;
    const d = data(); if (!d) { close(); return; }
    customSetup?.render();
    const fight = d.fight, p = character(d), fighting = active(d), pending = Boolean(fight?.pending);
    for (const key of fields) { if (document.activeElement !== el(key)) el(key).value = p[key] ?? 0; el(key).disabled = pending; }
    for (const key of toggles) { el(key).checked = Boolean(p[key]); el(key).disabled = pending; }
    el('weapon').value = typeof p.weapon === 'number' ? 'custom' : p.weapon;
    if (typeof p.weapon === 'number' && document.activeElement !== el('weapon_bonus')) el('weapon_bonus').value = p.weapon;
    el('armour').value = p.armour ?? 'none';
    el('weapon').disabled = el('armour').disabled = el('weapon_bonus').disabled = el('staff_bonus').disabled = pending;
    el('encounter').disabled = fighting; el('start').disabled = fighting || p.lifePoints <= 0;
    el('roll_character').disabled = fighting;
    const previous = Number(el('target').value), enemies = fight?.enemies ?? [];
    el('target').innerHTML = enemies.map((e, i) => `<option value="${i}" ${ancientEvilEnemyActive(fight, i) ? '' : 'disabled'}>${escapeHtml(e.name)} (${Math.max(0, e.lifePoints)} ${tk('life_abbr')})</option>`).join('');
    const target = enemies.findIndex((e, i) => ancientEvilEnemyActive(fight, i));
    el('target').value = String(fight && ancientEvilEnemyActive(fight, previous) ? previous : Math.max(0, target));
    el('foes').innerHTML = enemies.map((e, i) => `<label class="inv-edit-row">${escapeHtml(e.name)}<input class="inv-edit-input inv-qty-input" type="number" min="0" step="0.5" data-enemy="${i}" value="${Math.max(0, e.lifePoints)}" ${pending || !fighting ? 'disabled' : ''}></label>`).join('');
    el('status').textContent = fight ? tk('status.' + (fight.outcome ?? fight.pending ?? (fight.manualGroup ? 'group' : fight.turn ?? 'initiative'))) : '';
    for (const key of actions) el(key).disabled = !fighting || pending;
    el('death_luck').hidden = fight?.pending !== 'death-luck'; el('death_luck').disabled = fight?.pending !== 'death-luck';
    el('initiative').hidden = Boolean(fight?.manualGroup); el('initiative').disabled ||= Boolean(fight?.turn);
    el('end_round').hidden = !fight?.manualGroup;
    el('serpent').hidden = !fight?.encounter.openingCheck || fight.serpentChecked;
    el('player_attack').disabled ||= !fight?.manualGroup && fight?.turn !== 'player' || Boolean(fight?.encounter.passiveAttempts);
    el('enemy_attack').disabled ||= !fight?.manualGroup && fight?.turn !== 'enemy';
    const spell = el('spell').value, available = ancientEvilCastAvailability(p, fight?.encounter.section, spell);
    el('cast').disabled = !fight || Boolean(fight.encounter.noMagic) || Boolean(available.error && available.error !== 'inclination-required') ||
      Boolean(fight.outcome) && !(spell === 'resurrection' && p.lifePoints <= 0) || pending && spell !== 'resurrection' ||
      spell === 'resurrection' && p.lifePoints > 0 || spell !== 'resurrection' && !fight?.manualGroup && fight?.turn !== 'player';
    el('destination_row').hidden = spell !== 'retrace';
    el('trade').disabled = pending || p.lifePoints <= 0;
    el('meditate').disabled = pending || fighting || !p.meditationKnown || p.lifePoints <= 0;
    el('heal').disabled = fight?.outcome !== 'win' || fight?.rubyUsed || !p.rubyPendant || p.lifePoints <= 0;
    el('log').innerHTML = d.log.slice(-100).map(line => `<div class="bsim-log-line">${escapeHtml(line)}</div>`).join('');
    el('history').innerHTML = d.history.slice(-50).reverse().map(h => `<div>${escapeHtml(h.enemy)}: ${tk('status.' + h.outcome)}</div>`).join('');
    decorateOutcome(el('status'), fight?.outcome);
    decorateHistory(el('history'), d.history.slice(-50).reverse());
  }

  function setSim537Visible(value) { if (el('btn')) el('btn').style.display = value ? '' : 'none'; if (!value) close(); }
  function initSim537() {
    if (el('overlay')) return;
    const overlay = document.createElement('div'); overlay.id = `${ID}-overlay`; overlay.className = 'inv-overlay';
    overlay.innerHTML = `<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title">${tk('title')}</span><button id="${ID}-close" class="inv-close-btn" aria-label="${t('btn.close')}">&times;</button></div>
      <div class="bsim-body"><div class="bsim-col bsim-col-left"><div class="bsim-side"><div class="bsim-side-title">${tk('player')}</div>${fields.map(field).join('')}
      <label class="inv-edit-row">${tk('weapon')}<select id="${ID}-weapon" class="inv-edit-input">${Object.keys(FIRE_WOLF_WEAPONS).map(key => `<option value="${key}">${tk('weapon.' + key)}</option>`).join('')}<option value="custom">${tk('custom')}</option></select></label>${field('weapon_bonus')}${field('staff_bonus')}
      <label class="inv-edit-row">${tk('armour')}<select id="${ID}-armour" class="inv-edit-input">${['none', 'leather', 'chain', 'plate'].map(key => `<option value="${key}">${tk(key)}</option>`).join('')}<option value="20">${tk('dragonskin')}</option></select></label>
      ${toggles.map(toggle).join('')}${button('roll_character')}${button('heal')}</div>
      <div class="bsim-side"><label class="inv-edit-row">${tk('encounter')}<select id="${ID}-encounter" class="inv-edit-input">${catalog.encounters.map(e => `<option value="${e.section}">${escapeHtml(e.enemies.map(key => catalog.roster[key].name).join(', '))} (${tk('section', { section: e.section })})</option>`).join('')}</select></label>
      <p>${tk('manual_note')}</p><p>${tk('special_note')}</p>${button('start')}<select id="${ID}-target" class="inv-edit-input" aria-label="${tk('enemy')}"></select><div id="${ID}-foes"></div><div id="${ID}-status" class="bsim-status"></div>${actions.filter(key => key !== 'apply_damage').map(button).join('')}${field('manual_damage')}${button('apply_damage')}</div>
      <div class="bsim-side"><p>${tk('magic_note')}</p><label class="inv-edit-row">${tk('spell')}<select id="${ID}-spell" class="inv-edit-input">${Object.entries(ANCIENT_EVIL_SPELL_COSTS).map(([key, cost]) => `<option value="${key}">${tk('spell.' + key)} (${cost})</option>`).join('')}</select></label>
      <label id="${ID}-destination_row" class="inv-edit-row">${tk('destination')}<input id="${ID}-destination" class="inv-edit-input"></label>${button('cast')}${field('trade_amount')}${button('trade')}${button('meditate')}</div></div>
      <div class="bsim-col bsim-col-right"><details class="bsim-history"><summary>${tk('history')}</summary><div id="${ID}-history" class="bsim-history-list"></div></details><div id="${ID}-log" class="bsim-log"></div></div></div></div>`;
    document.body.appendChild(overlay);
    customSetup = createDemonOpponentSetup({document, id: ID, t, tk, roster: Object.values(catalog.roster), getRun: currentPlaythrough, getData: data});
    const btn = document.createElement('button'); btn.id = `${ID}-btn`; btn.innerHTML = shortcutLabel(t('battlesim.title')); btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn); btn.addEventListener('click', open); el('close').addEventListener('click', close);
    let backdropDown = false;
    overlay.addEventListener('mousedown', event => { backdropDown = event.target === overlay; });
    overlay.addEventListener('click', event => { if (backdropDown && event.target === overlay) close(); });
    registerPanelShortcut('KeyS', { getButton: () => btn, getOverlay: () => overlay, otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlay.id), open, close });
    el('start').addEventListener('click', start);
    for (const key of ['encounter', 'spell', 'target', 'destination']) el(key).addEventListener('change', renderSim537);
    for (const key of actions) el(key).addEventListener('click', () => act(key));
    el('cast').addEventListener('click', () => {
      const d = data(); if (!d?.fight) return;
      result(d, castAncientEvilSpell(d.fight, el('spell').value, { target: Number(el('target').value), destination: el('destination').value.trim(), visited: currentPlaythrough()?.path ?? [] }));
    });
    el('roll_character').addEventListener('click', () => {
      const d = data(), pt = currentPlaythrough(); if (!d || active(d)) return;
      showConfirm(tk('new_character_confirm'), () => {
        if (Number(currentBookId) !== bookId || currentPlaythrough() !== pt || active(d)) return;
        d.player = { ...rollAncientEvilCharacter(), weapon: 'doombringer', armour: 'none' }; d.fight = null; store(d);
      });
    });
    el('heal').addEventListener('click', () => { const d = data(); if (d?.fight) result(d, useAncientEvilRuby(d.fight)); });
    el('trade').addEventListener('click', () => { const d = data(); if (d && !d.fight?.pending) result(d, tradeAncientEvilLifeForPower(character(d), number('trade_amount'))); });
    el('meditate').addEventListener('click', () => {
      const d = data(); if (!d || active(d) || !character(d).meditationKnown || character(d).lifePoints <= 0) return;
      character(d).power = Math.max(100, character(d).power); character(d).maxPower = Math.max(character(d).maxPower, character(d).power); store(d);
    });
    for (const key of fields) el(key).addEventListener('change', () => {
      const d = data(), value = number(key); if (!d || d.fight?.pending || !Number.isFinite(value) || value < 0 || key === 'skill' && value > 96) return;
      character(d)[key] = value; if (d.fight && !d.fight.outcome) checkAncientEvilFight(d.fight); store(d);
    });
    for (const key of [...toggles, 'weapon', 'armour', 'weapon_bonus']) el(key).addEventListener('change', () => {
      const d = data(); if (!d || d.fight?.pending) return;
      if (key === 'weapon_bonus' || key === 'weapon' && el('weapon').value === 'custom') {
        const value = number('weapon_bonus'); if (!Number.isFinite(value) || value < 0) return; character(d).weapon = value;
      } else character(d)[key] = toggles.includes(key) ? el(key).checked : el(key).value;
      store(d);
    });
    el('foes').addEventListener('change', event => {
      const d = data(), fight = d?.fight, input = event.target;
      if (!fight || fight.pending || fight.outcome || input.dataset.enemy === undefined) return;
      const value = input.value.trim() === '' ? NaN : Number(input.value);
      if (!Number.isFinite(value) || value < 0) return;
      const enemy = fight.enemies[Number(input.dataset.enemy)]; if (!enemy) return;
      enemy.lifePoints = value; checkAncientEvilFight(fight); store(d);
    });
  }

  return { init: initSim537, render: renderSim537, setVisible: setSim537Visible };
}

export const { init, render, setVisible } = connectAncientEvilPanel(definition, originalAncientEvilCatalog);
export { init as initSim537, render as renderSim537, setVisible as setSim537Visible };
