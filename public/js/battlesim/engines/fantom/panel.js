import {createOpponentEditor} from '../../opponents.js';
import {decorateOutcome} from '../../outcome.js';
import {createD20Forms} from '../d20/forms.js';
import {nextAttack, resolveAttack, startFight} from './core.js';

const difficulties = ['easy', 'normal', 'hard'];
const skills = ['brawling', 'armed', 'firearm'];

export function createFantomPanel({document, definition, t, getCatalog, getRun, getBookId,
  isReadOnly, saveState, getButtonRow, showConfirm, showAlert, registerShortcut}) {
  const key = definition.stateKey;
  const ui = createD20Forms(document, key, name => t(definition.i18nPrefix + '.' + name));
  let overlay, launch, fields, editor, note, attackArea, report, start, cancel, catalog;
  let mountedRun, mountedState;
  const close = () => overlay?.classList.remove('active');
  const run = () => Number(getBookId()) === definition.id ? getRun() : null;
  const editable = () => Boolean(run()) && !isReadOnly();
  const encounter = () => catalog.encounters.find(entry => String(entry.section) === fields.encounter.value);
  const weaponOptions = ids => catalog.weapons
    .filter(row => !ids || ids.includes(row.id)).map(({id, label}) => [id, label]);
  const difficultyOptions = () => difficulties.map(value => [value, ui.tr(value)]);
  const customOpponent = () => ({name: '', skill: 6, hp: 10, weapon: 'fists', target: 'normal'});

  function chooseEncounter(opponentSetup) {
    const preset = encounter();
    const oldWeapon = fields.weapon.value;
    fields.weapon.replaceChildren();
    for (const [value, label] of weaponOptions(preset?.playerWeapons)) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      fields.weapon.append(option);
    }
    if ([...fields.weapon.options].some(option => option.value === oldWeapon)) fields.weapon.value = oldWeapon;
    fields.target.value = preset?.playerTarget ?? 'normal';
    fields.target.disabled = !editable() || Boolean(preset?.playerTarget);
    fields.extraAttack.closest('label').hidden = !preset?.optionalSecondAttack;
    fields.athletics.closest('label').hidden = preset?.damageWithoutAthletics == null;
    editor.set(opponentSetup ?? preset?.opponents ?? [customOpponent()]);
    editor.fixCount(Boolean(preset));
    note.textContent = preset?.note ?? (preset?.initialDamage
      ? ui.tr('beforeFight').replace('{amount}', preset.initialDamage) : '');
    note.hidden = !note.textContent;
  }

  function renderReport(state) {
    report.replaceChildren();
    const fight = state?.fight;
    if (!fight) ui.text(report, ui.tr(editable() ? 'ready' : 'readOnly'));
    if (fight) {
      const status = ui.text(report, ui.tr(fight.status), 'h3');
      decorateOutcome(status, fight.status);
      for (const actor of [fight.hero, ...fight.opponents]) {
        ui.text(report, ui.tr('healthLine').replace('{name}', actor.name).replace('{hp}', actor.hp));
      }
      const log = document.createElement('div');
      log.className = 'bsim-log';
      log.setAttribute('role', 'log');
      report.append(log);
      for (const event of fight.log.slice(-100).reverse()) {
        if (event.kind === 'initialDamage') {
          ui.text(log, ui.tr('initialDamage').replace('{amount}', event.amount)).className = 'bsim-log-danger';
        } else {
          const result = ui.tr(event.hit ? 'hit' : 'miss').replace('{damage}', event.damage);
          const line = ui.tr('logLine').replace('{attacker}', event.attacker).replace('{defender}', event.defender)
            .replace('{weapon}', event.weapon).replace('{roll}', event.roll).replace('{result}', result);
          ui.text(log, line).className = event.hit
            ? event.side === 'hero' ? 'bsim-log-success' : 'bsim-log-danger'
            : 'bsim-log-muted';
        }
      }
    }
    if (state?.history?.length) {
      const history = ui.group(report, 'history');
      history.className = 'bsim-history';
      for (const item of state.history.slice(-50).reverse()) {
        decorateOutcome(ui.text(history, item.enemy + ' · ' + ui.tr(item.outcome)), item.outcome);
      }
    }
  }

  function update(expectedRun, expectedState, change) {
    if (!editable() || run() !== expectedRun || expectedRun[key] !== expectedState) return;
    try {
      const state = change(expectedState ?? {setup: null, history: [], fight: null});
      if (!state) return;
      const {fight} = state;
      if (['win', 'loss'].includes(fight.status) && !fight.recorded) {
        state.fight = {...fight, recorded: true};
        const preset = catalog.encounters.find(entry => entry.section === fight.section);
        state.history = [...state.history.slice(-199), {
          enemy: preset?.name ?? fight.opponents.map(row => row.name).join(', '),
          section: String(fight.section ?? 'custom'),
          outcome: fight.status, rounds: Math.max(1, fight.round), hp: fight.hero.hp,
          ts: Math.max(Date.now(), (state.history.at(-1)?.ts ?? 0) + 1),
        }];
      }
      expectedRun[key] = state;
      saveState();
      render();
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      showAlert(ui.tr('invalid'));
    }
  }

  function render() {
    if (!overlay) return;
    const currentRun = run();
    const state = currentRun?.[key];
    if (currentRun !== mountedRun || state !== mountedState) {
      mountedRun = currentRun;
      mountedState = state;
      const setup = state?.setup ?? catalog.prepared;
      fields.encounter.value = String(setup.section ?? '');
      chooseEncounter(setup.opponents);
      fields.skill.value = setup.skill;
      fields.hp.value = state?.fight?.hero.hp || setup.hp;
      fields.weapon.value = setup.weapon ?? fields.weapon.value;
      fields.target.value = setup.target ?? fields.target.value;
      fields.extraAttack.checked = setup.extraAttack ?? true;
      fields.athletics.checked = setup.athletics ?? false;
      for (const skill of skills) fields[skill].checked = setup.skills.includes(skill);
    }
    const locked = state?.fight?.status === 'fighting';
    for (const field of Object.values(fields)) field.disabled = locked || !editable();
    fields.target.disabled ||= Boolean(encounter()?.playerTarget);
    editor.lock(locked || !editable());
    cancel.hidden = !locked;
    cancel.disabled = !editable();
    start.disabled = locked || !editable();
    attackArea.replaceChildren();
    const turn = locked && nextAttack(state.fight);
    if (turn && editable()) {
      const attackLabel = turn.side === 'hero' ? 'heroTurn' : 'opponentTurn';
      const weapon = catalog.weapons.find(entry => entry.id === turn.weapon).label;
      ui.text(attackArea, ui.tr(attackLabel).replace('{weapon}', weapon));
      const target = turn.targets.length > 1 ? ui.field(attackArea, 'targetOpponent', {entries:
        turn.targets.map(id => [id, state.fight.opponents[id].name])}) : null;
      const roll = ui.field(attackArea, 'manualRoll', {type:'number', min:1, max:10, optional:true});
      ui.button(attackArea, 'roll', () => update(currentRun, state, saved => {
        const number = ui.number(roll, true) ?? Math.floor(Math.random() * 10) + 1;
        const fight = resolveAttack(saved.fight, number, target?.value);
        return {...saved, fight};
      }));
    }
    renderReport(state);
  }

  function init() {
    if (overlay) return;
    catalog = getCatalog();
    const mount = document.createElement('div');
    mount.id = key + '-overlay';
    mount.className = 'inv-overlay';
    mount.innerHTML = '<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title"></span><button type="button" class="inv-close-btn">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"></div><div class="bsim-col bsim-col-right"></div></div></div>';
    overlay = mount;
    mount.querySelector('.inv-modal-title').textContent = ui.tr('title');
    const closer = mount.querySelector('.inv-close-btn');
    closer.setAttribute('aria-label', t('btn.close'));
    closer.addEventListener('click', close);
    const left = mount.querySelector('.bsim-col-left');
    report = mount.querySelector('.bsim-col-right');
    ui.text(left, ui.tr('rules'));
    fields = {
      encounter: ui.field(left, 'encounter', {entries:[['', ui.tr('custom')],
        ...catalog.encounters.map(entry => [entry.section, entry.section + ' · ' + entry.name])]}),
      skill: ui.field(left, 'combatSkill', {type:'number', min:0, max:100}),
      hp: ui.field(left, 'constitution', {type:'number', min:1, max:300}),
      weapon: ui.field(left, 'weapon', {entries:weaponOptions()}),
      target: ui.field(left, 'playerTarget', {entries:difficultyOptions()}),
      extraAttack: ui.checkbox(left, 'extraAttack', true),
      athletics: ui.checkbox(left, 'athletics'),
    };
    for (const skill of skills) fields[skill] = ui.checkbox(left, skill);
    note = ui.text(left, '');
    editor = createOpponentEditor({document, id:key, t,
      presets: catalog.encounters.flatMap(entry => entry.opponents.map(({name, hp, skill, target, weapon}) =>
        ({displayName:name, hp, skill, target, weapon}))),
      fields: [
        {key:'skill', label:ui.tr('combatSkill'), min:0, max:100, defaultValue:6},
        {key:'hp', label:ui.tr('constitution'), min:1, max:300, defaultValue:10},
        {key:'weapon', label:ui.tr('weapon'), options:weaponOptions().map(([value, label]) => ({value,label})), defaultValue:'fists'},
        {key:'target', label:ui.tr('enemyTarget'), options:difficultyOptions().map(([value, label]) => ({value,label})), defaultValue:'normal'},
      ],
    });
    fields.encounter.addEventListener('change', () => {
      if (!editable()) return;
      chooseEncounter();
    });
    left.append(editor.element);
    start = ui.button(left, 'start', () => update(run(), run()?.[key], old => {
      if (old.fight?.status === 'fighting') return null;
      const preset = encounter();
      const opponents = editor.read().map((row, index) => {
        const printed = preset?.opponents[index];
        return {...row, name: row.displayName,
          attacks: row.weapon === printed?.weapon ? printed.attacks : undefined};
      });
      const setup = {
        section:preset?.section, skill:ui.number(fields.skill), hp:ui.number(fields.hp),
        target:fields.target.value, weapon:fields.weapon.value, athletics:fields.athletics.checked,
        extraAttack:fields.extraAttack.checked, skills:skills.filter(skill => fields[skill].checked), opponents,
      };
      return {...old, setup, fight:startFight(catalog.weapons, setup, preset)};
    }));
    cancel = ui.button(left, 'cancel', () => {
      const currentRun = run();
      const state = currentRun?.[key];
      if (editable() && state?.fight?.status === 'fighting') showConfirm(ui.tr('cancelConfirm'),
        () => update(currentRun, state, saved => ({...saved, fight:{...saved.fight, status:'cancelled'}})));
    });
    attackArea = document.createElement('div');
    left.append(attackArea);
    const open = () => {
      render();
      mount.classList.add('active');
    };
    launch = document.createElement('button');
    launch.id = key + '-btn';
    launch.type = 'button';
    launch.style.display = 'none';
    launch.addEventListener('click', open);
    getButtonRow().append(launch);
    document.body.append(mount);
    let backdrop = false;
    mount.addEventListener('pointerdown', event => { backdrop = event.target === mount; });
    mount.addEventListener('click', event => { if (backdrop && event.target === mount) close(); });
    registerShortcut({button:launch, overlay, open, close});
    render();
  }

  return {init, render, setVisible(value) {
    if (launch) launch.style.display = value ? '' : 'none';
    if (!value) close();
  }};
}
