import { createQuestState } from '../super-endless-quest/state.js';
import { createD20Forms } from '../d20/forms.js';
import { createOpponentEditor } from '../../opponents.js';
import { decorateOutcome } from '../../outcome.js';
import { startDuel, duelAction, validateDuelFight } from './core.js';

export function createShangriPanel({ document, definition, t, getRoster, getRun, getBookId,
  saveState, getButtonRow, showAlert, showConfirm, registerShortcut }) {
  const id = definition.stateKey;
  const ui = createD20Forms(document, id, key => t(definition.i18nPrefix + '.' + key));
  const store = createQuestState(() => ({run: getRun(), bookId: getBookId(), definition, saveState}),
    {validateFight: validateDuelFight});
  const keys = ['attack', 'defence', 'hp', 'shuriken', 'daggers'];
  let overlay, launcher, fields, editor, start, cancel, actions, right, token;
  let renderedRun, renderedOriginal;
  const close = () => overlay?.classList.remove('active');
  const active = state => state.fight?.status === 'fighting';

  function change(callback, expected = token) {
    try {
      if (store.update(state => {
        state.history = state.history.slice(-199);
        return callback(state);
      }, expected)) render();
    } catch { showAlert(ui.tr('invalid')); }
  }
  function act(kind) {
    change(state => {
      state.fight = duelAction(state.fight, {kind, expectedRevision: state.fight.revision});
      return state;
    });
  }

  function report(state) {
    right.replaceChildren();
    const fight = state.fight;
    decorateOutcome(ui.text(right, ui.tr(fight ? 'status.' + fight.status : 'ready'), 'h4'), fight?.status);
    if (fight) {
      ui.text(right, fight.player.name + ' · ' + ui.tr('hp') + ' ' + fight.player.hp);
      ui.text(right, fight.opponent.name + ' · ' + ui.tr('hp') + ' ' + fight.opponent.hp);
      if (fight.status === 'fighting') ui.text(right, ui.tr('phase.' + fight.phase));
      if (fight.opponent.section && (fight.status === 'win' || fight.status === 'loss')) {
        ui.text(right, ui.tr('destination.' + fight.status));
      }
      ui.text(right, ui.tr('log'), 'h4').className = 'bsim-side-title';
      const log = document.createElement('div'); log.className = 'bsim-log'; right.append(log);
      for (const event of [...fight.events].reverse()) {
        let line = ui.tr('event.' + event.kind), color = 'muted';
        if (event.kind === 'attack') {
          line = ui.tr('phase.' + event.actor) + ' · ' + event.attack + ' (' + event.attackDie + ') / '
            + event.defence + ' (' + event.defenceDie + ') · ' + ui.tr(event.hit ? 'hit' : 'miss');
          if (event.hit) color = event.actor === 'player' ? 'success' : 'danger';
        } else if (event.kind === 'shuriken' || event.kind === 'daggers') {
          line += (event.dice ? ' · [' + event.dice.join(', ') + ']' : '') + ' · ' + ui.tr('damage') + ' ' + event.damage;
          if (event.damage) color = 'success';
        } else if (event.kind === 'sword' && event.unused) line += ' · ' + ui.tr('unused');
        ui.text(log, line).className = 'bsim-log-' + color;
      }
    }
    if (state.history.length) {
      ui.text(right, ui.tr('history'), 'h4').className = 'bsim-side-title';
      for (const row of state.history.slice(-30).reverse()) {
        decorateOutcome(ui.text(right, row.enemy + ' · ' + ui.tr('status.' + row.outcome)), row.outcome);
      }
    }
  }

  function render() {
    if (!overlay) return;
    const snapshot = store.snapshot();
    if (!snapshot) { token = null; renderedRun = renderedOriginal = null; close(); return; }
    if (renderedRun !== snapshot.run || renderedOriginal !== snapshot.original) {
      renderedRun = snapshot.run; renderedOriginal = snapshot.original;
      const {player, opponent} = snapshot.state;
      for (const key of keys) fields[key].value = player?.[key] ?? (key === 'shuriken' || key === 'daggers' ? 0 : '');
      editor.set([opponent ? {...opponent, displayName: opponent.name} : {}]);
    }
    token = snapshot;
    const fight = snapshot.state.fight, locked = active(snapshot.state);
    for (const field of Object.values(fields)) field.disabled = locked;
    editor.lock(locked); start.disabled = locked; cancel.disabled = !locked;
    actions.replaceChildren();
    if (locked && fight.phase === 'opening') {
      if (fight.player.shuriken) ui.button(actions, 'throwShuriken', () => act('shuriken'));
      if (fight.player.daggers) ui.button(actions, 'throwDaggers', () => act('daggers'));
      ui.button(actions, 'drawSword', () => act('sword'));
    } else if (locked) ui.button(actions, 'attackRoll', () => act('attack'));
    report(snapshot.state);
  }

  function init() {
    if (overlay) return;
    overlay = document.createElement('div'); overlay.id = id + '-overlay'; overlay.className = 'inv-overlay';
    overlay.innerHTML = '<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title"></span><button type="button" class="inv-close-btn">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"></div><div class="bsim-col bsim-col-right"></div></div></div>';
    overlay.querySelector('.inv-modal-title').textContent = ui.tr('title');
    const closer = overlay.querySelector('.inv-close-btn');
    closer.setAttribute('aria-label', t('btn.close')); closer.addEventListener('click', close);
    const left = overlay.querySelector('.bsim-col-left'); right = overlay.querySelector('.bsim-col-right');
    ui.text(left, ui.tr('rules'));
    fields = Object.fromEntries(keys.map(key => [key, ui.field(left, key, {
      type: 'number', min: key === 'hp' ? 1 : 0, max: key === 'shuriken' ? 10 : key === 'daggers' ? 3 : 1000,
    })]));
    editor = createOpponentEditor({document, id, t, language: definition.language,
      presets: getRoster().map(row => ({...row, displayName: row.name})),
      fields: keys.slice(0, 3).map(key => ({key, label: ui.tr(key), min: key === 'hp' ? 1 : 0, max: 1000}))});
    editor.fixCount(true); left.append(editor.element);
    start = ui.button(left, 'start', () => change(state => {
      if (active(state)) return null;
      const opponent = editor.read()[0];
      state.fight = startDuel({name: ui.tr('player'), ...Object.fromEntries(keys.map(key => [key, ui.number(fields[key])]))},
        {...opponent, name: opponent.displayName || ui.tr('enemy')});
      return state;
    }));
    actions = document.createElement('div'); actions.id = id + '-controls'; left.append(actions);
    cancel = ui.button(left, 'cancel', () => {
      const expected = token;
      if (!expected || !active(expected.state)) return;
      showConfirm(ui.tr('cancelConfirm'), () => change(state => {
        state.fight = duelAction(state.fight, {kind: 'cancel', expectedRevision: state.fight.revision});
        return state;
      }, expected));
    });
    document.body.append(overlay);
    launcher = document.createElement('button'); launcher.id = id + '-btn'; launcher.style.display = 'none';
    getButtonRow().append(launcher);
    const open = () => {
      if (!store.snapshot()) { showAlert(t('battlesim.no_active_playthrough')); return; }
      render(); overlay.classList.add('active');
    };
    launcher.addEventListener('click', open);
    registerShortcut({button: launcher, overlay, open, close});
    let backdrop = false;
    overlay.addEventListener('mousedown', event => { backdrop = event.target === overlay; });
    overlay.addEventListener('click', event => { if (backdrop && event.target === overlay) close(); });
    overlay.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
  }
  return {init, render, setVisible(value) { if (launcher) launcher.style.display = value ? '' : 'none'; if (!value) close(); }};
}
