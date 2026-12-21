import {createQuestState} from '../super-endless-quest/state.js';
import {createD20Forms} from '../d20/forms.js';
import {createOpponentEditor} from '../../opponents.js';
import {decorateOutcome, renderHistory} from '../../outcome.js';
import {adjectives, combatSkills, resolveDramaCheck, validateDramaCheck} from './combat.js';

export function createDramaCheckPanel(getContext, definition, encounters) {
  const context = () => getContext();
  const id = definition.stateKey;
  const ui = createD20Forms(document, id, key => context().t(`${definition.i18nPrefix}.${key}`));
  const store = createQuestState(() => ({...context(), definition}), {validateFight: validateDramaCheck});
  const defaults = Object.fromEntries([...combatSkills.map(key => [key, 0]), ['wounds', 0], ['drama', 5]]);
  const fields = {}, traits = {};
  let overlay, launcher, editor, note, modifiers, report, roll, reset, custom, token, mountedRun, mountedOriginal;

  const close = () => overlay?.classList.remove('active');
  const caption = entry => `§${entry.section} · ${entry.name}`;
  const customEncounter = () => ({displayName: '', skill: combatSkills[0], difficulty: -2});
  const currentPreset = row => encounters.find(entry => caption(entry) === row.displayName
    && entry.skill === row.skill && entry.difficulty === Number(row.difficulty));

  function updateSpend() {
    fields.spend.max = Math.max(0, Number(fields.drama.value) || 0);
    fields.spend.value = Math.min(Number(fields.spend.value) || 0, Number(fields.spend.max));
    fields.spend.disabled = context().isReadOnly() || Number(fields.spend.max) === 0;
  }

  function showSetup() {
    const preset = currentPreset(editor.snapshot()[0]);
    note.textContent = preset ? `${ui.tr('applicable')}: ${preset.modifiers.map(({trait, bonus}) => `${ui.tr(trait)} +${bonus}`).join(', ') || ui.tr('none')}` : ui.tr('customNote');
    fields.customTraitBonus.closest('label').hidden = Boolean(preset);
    modifiers.hidden = !preset;
    for (const [key, input] of Object.entries(traits)) input.closest('label').hidden = !preset || !preset.modifiers.some(value => value.trait === key);
  }

  function display(state) {
    report.replaceChildren();
    const fight = state.fight;
    const heading = ui.text(report, ui.tr(fight ? `status.${fight.status}` : 'ready'), 'h4');
    heading.className = 'bsim-side-title';
    decorateOutcome(heading, fight?.status);
    if (fight) {
      ui.text(report, fight.opponent.name);
      const log = document.createElement('div'); log.className = 'bsim-log'; report.append(log);
      const skill = fight.opponent.skill;
      ui.text(log, `${fight.dice[0]} − ${fight.dice[1]} + ${fight.player[skill]} (${ui.tr(skill)}) + (${fight.opponent.difficulty}) (${ui.tr('difficulty')}) + ${fight.traitBonus} (${ui.tr('modifiers')}) + ${fight.spent} (${ui.tr('drama')}) + (${fight.penalty}) (${ui.tr('wounds')}) = ${fight.total}`)
        .className = `bsim-log-${fight.status === 'win' ? 'success' : 'danger'}`;
      if (fight.destination) ui.text(report, `${ui.tr('continue')} ${fight.destination}`).className = 'bsim-log-accent';
      ui.text(report, `${ui.tr('drama')}: ${fight.player.drama}`);
    }
    if (state.history.length) {
      ui.text(report, ui.tr('history'), 'h4').className = 'bsim-side-title';
      const list = document.createElement('div'); report.append(list);
      renderHistory(list, state.history.slice(-30).reverse(), row => `${row.enemy} · ${ui.tr(`status.${row.outcome}`)}`);
    }
  }

  function render() {
    if (!overlay) return;
    const snapshot = store.snapshot();
    if (!snapshot) {token = mountedRun = mountedOriginal = null; report.replaceChildren(); close(); return;}
    const state = snapshot.state;
    if (snapshot.run !== mountedRun || snapshot.original !== mountedOriginal) {
      for (const key of Object.keys(defaults)) fields[key].value = state.player?.[key] ?? state.setup?.player?.[key] ?? defaults[key];
      for (const [key, input] of Object.entries(traits)) input.checked = (state.setup?.adjectives ?? []).includes(key);
      editor.set([state.setup?.encounter ?? customEncounter()]);
      fields.customTraitBonus.value = state.setup?.customTraitBonus ?? 0;
      fields.spend.value = 0;
      showSetup(); mountedRun = snapshot.run; mountedOriginal = snapshot.original;
    }
    token = snapshot;
    const readOnly = context().isReadOnly();
    for (const input of [...Object.values(fields), ...Object.values(traits)]) input.disabled = readOnly;
    updateSpend(); editor.lock(readOnly); roll.disabled = custom.disabled = readOnly; reset.disabled = readOnly || !state.fight;
    display(state);
  }

  function resolve() {
    if (!token || context().isReadOnly()) return;
    try {
      const row = editor.read()[0], preset = currentPreset(row);
      const customTraitBonus = preset ? 0 : ui.number(fields.customTraitBonus);
      const encounter = preset ?? {name: row.displayName || ui.tr('custom'), skill: row.skill, difficulty: row.difficulty, customTraitBonus};
      const player = Object.fromEntries(Object.keys(defaults).map(key => [key, ui.number(fields[key])]));
      const owned = Object.keys(traits).filter(key => traits[key].checked && preset?.modifiers.some(value => value.trait === key));
      const dice = fields.first.value || fields.second.value ? [ui.number(fields.first), ui.number(fields.second)] : undefined;
      const fight = resolveDramaCheck(player, encounter, {adjectives: owned, spend: ui.number(fields.spend), dice});
      if (store.update(state => {
        state.history = state.history.slice(-199); state.fight = fight;
        state.setup = {player, encounter: row, adjectives: owned, customTraitBonus}; return state;
      }, token)) {fields.first.value = fields.second.value = ''; render();}
    } catch {context().showAlert(ui.tr('invalid'));}
  }

  function init() {
    if (overlay) return;
    overlay = document.createElement('div'); overlay.id = `${id}-overlay`; overlay.className = 'inv-overlay';
    overlay.innerHTML = '<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title"></span><button type="button" class="inv-close-btn">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"></div><div class="bsim-col bsim-col-right"></div></div></div>';
    overlay.querySelector('.inv-modal-title').textContent = ui.tr('title');
    const closer = overlay.querySelector('.inv-close-btn'); closer.setAttribute('aria-label', context().t('btn.close')); closer.addEventListener('click', close);
    const left = overlay.querySelector('.bsim-col-left'); report = overlay.querySelector('.bsim-col-right');
    ui.text(left, ui.tr('rules'));
    for (const [key, value] of Object.entries(defaults)) fields[key] = ui.field(left, key, {type: 'number', value, min: 0, max: key === 'wounds' ? 6 : key === 'drama' ? 999 : 3});
    fields.spend = ui.field(left, 'spend', {type: 'number', value: 0, min: 0, max: 5});
    fields.drama.addEventListener('input', updateSpend);
    const labels = {opponents: 'encounter', name: 'name', add: 'add', remove: 'remove'};
    editor = createOpponentEditor({document, id, t: key => ui.tr(labels[key.split('.').at(-1)]),
      fields: [{key: 'skill', label: ui.tr('skill'), options: combatSkills.map(value => ({value, label: ui.tr(value)}))},
        {key: 'difficulty', label: ui.tr('difficulty'), min: -20, max: 20}],
      presets: encounters.map(entry => ({...entry, displayName: caption(entry)})), onSelect: showSetup});
    editor.set([customEncounter()]); editor.fixCount(true); left.append(editor.element); note = ui.text(left, '');
    fields.customTraitBonus = ui.field(left, 'customTraitBonus', {type: 'number', value: 0, min: 0, max: 30});
    modifiers = ui.group(left, 'modifiers', true);
    for (const key of adjectives) traits[key] = ui.checkbox(modifiers, key);
    editor.element.addEventListener('input', showSetup); editor.element.addEventListener('change', showSetup);
    custom = ui.button(left, 'custom', () => {if (!context().isReadOnly()) {editor.set([customEncounter()]); showSetup();}});
    const manual = ui.group(left, 'manualDice');
    fields.first = ui.field(manual, 'positiveDie', {type: 'number', min: 1, max: 6, optional: true});
    fields.second = ui.field(manual, 'negativeDie', {type: 'number', min: 1, max: 6, optional: true});
    roll = ui.button(left, 'roll', resolve);
    reset = ui.button(left, 'reset', () => {
      if (!token || context().isReadOnly()) return;
      if (store.update(state => {state.fight = null; return state;}, token)) render();
    });
    document.body.append(overlay); launcher = document.createElement('button'); launcher.id = `${id}-btn`; launcher.style.display = 'none';
    launcher.innerHTML = context().shortcutLabel(context().t('battlesim.title')); context().getPlayBtnRow().append(launcher);
    launcher.addEventListener('click', () => {render(); if (token) overlay.classList.add('active');});
    context().registerPanelShortcut('KeyS', {getButton: () => launcher, getOverlay: () => overlay,
      otherOverlayIds: context().ALL_PANEL_OVERLAY_IDS.filter(key => key !== overlay.id), open: () => launcher.click(), close});
    let backdrop = false;
    overlay.addEventListener('mousedown', event => {backdrop = event.target === overlay;});
    overlay.addEventListener('click', event => {if (backdrop && event.target === overlay) close();});
    overlay.addEventListener('keydown', event => {if (event.key === 'Escape') {event.stopPropagation(); close();}});
  }

  return {init, render, setVisible(value) {if (launcher) launcher.style.display = value ? '' : 'none'; if (!value) close();}};
}
