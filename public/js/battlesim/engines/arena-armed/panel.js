import { currentBookId, currentPlaythrough, saveState } from '../../run-context.js';
import { createOpponentEditor } from '../../opponents.js';
import { ALL_PANEL_OVERLAY_IDS, escapeHtml, registerPanelShortcut, shortcutLabel } from '../../../core/util.js';
import { formatDisplayDate } from '../../../core/date-format.js';
import { t } from '../../../i18n.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { arenaOpeningTactic } from './combat.js';
import { advanceArmedBout, adjustArmedBout } from './state.js';

const STATS = ['strength', 'agility', 'speed', 'mastery', 'endurance'];
const TACTICS = ['direct', 'cautious', 'waiting'];
const TRAPS = ['saw', 'hedgehog', 'wave'];
const DEFAULT_STATS = { strength: 8, agility: 8, speed: 8, mastery: 6, endurance: 50 };
const ADJUSTMENTS = ['loss', 'strength', 'agility', 'speed', 'reserve', 'aggression'];
const adjustmentId = key => 'trap' + key[0].toUpperCase() + key.slice(1);

export function createArmedArenaPanel(definition, getRoster) {
  const { id: bookId, stateKey: id, language } = definition;
  const copy = (key, vars) => t('battlesim.arenaArmed.' + (language === 'bg' ? 'bg.' : '') + key, vars);
  const label = key => escapeHtml(copy(key));
  const el = key => document.getElementById(id + '-' + key);
  const option = (value, text) => '<option value="' + escapeHtml(value) + '">' + escapeHtml(text) + '</option>';
  const choices = keys => keys.map(key => option(key, copy(key)));
  const select = (name, options) => '<label class="inv-edit-row"><span>' + label(name)
    + '</span><select class="inv-edit-input" id="' + id + '-' + name + '">' + options.join('') + '</select></label>';
  const input = (name, min = 0) => '<label class="inv-edit-row"><span>' + label(name)
    + '</span><input id="' + id + '-' + name + '" class="inv-edit-input" type="number" min="' + min
    + '" max="9999" step="1" autocomplete="off" required></label>';
  const button = name => '<button type="button" class="bsim-action-btn" id="' + id + '-' + name + '">'
    + label(name) + '</button>';
  let editor, shownRun, status;

  function number(name) {
    const field = el(name);
    if (!field.checkValidity()) throw new RangeError();
    return field.valueAsNumber;
  }

  function updateOpening() {
    if (shownRun?.[id]?.rounds) return;
    const opponent = editor.snapshot()[0];
    el('enemyTactic').value = arenaOpeningTactic(el('prestige').valueAsNumber,
      el('mastery').valueAsNumber, Number(opponent.mastery)) ?? '';
  }

  function applyPreset(preset) {
    el('aggression').value = preset.aggression ?? 3;
    el('limit').value = preset.limit ?? 10;
    for (const trap of TRAPS) el(trap).checked = !!preset.traps?.includes(trap);
    updateOpening();
  }

  function showAdjustmentValues(data) {
    for (const key of ADJUSTMENTS) el(adjustmentId(key)).value = data?.[key] ?? 0;
  }

  function loadSetup(data) {
    const setup = data?.setup;
    for (const name of STATS) el(name).value = setup?.player[name] ?? DEFAULT_STATS[name];
    el('weapon').value = setup?.player.weapon ?? getRoster().weapons[0].id;
    el('prestige').value = setup?.prestige ?? 15;
    editor.set(setup?.opponent ? [setup.opponent] : []);
    applyPreset(setup ?? {});
    if (data?.rounds) el('enemyTactic').value = data.nextTactic;
    showAdjustmentValues({ aggression: data?.aggression ?? setup?.aggression ?? 3, reserve: data?.reserve ?? 0 });
  }

  function readSetup() {
    const rawLimit = el('limit').value;
    return {
      player: { ...Object.fromEntries(STATS.map(name => [name, number(name)])), weapon: el('weapon').value },
      opponent: editor.read()[0],
      aggression: number('aggression'), prestige: number('prestige'),
      limit: rawLimit === 'death' ? rawLimit : Number(rawLimit),
      traps: TRAPS.filter(key => el(key).checked),
    };
  }

  function store(data) {
    if (currentPlaythrough() !== shownRun) return;
    shownRun[id] = data;
    saveState();
    render();
  }

  function runAction(action, invalid = 'invalid') {
    try {
      const result = action(shownRun?.[id]);
      if (!result) return;
      status = result.nextTactic === '' ? copy('unspecified') : null;
      el('enemyTactic').value = result.nextTactic;
      showAdjustmentValues({ aggression: result.aggression, reserve: result.reserve });
      store(result);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      status = copy(invalid);
      render();
    }
  }

  function advance() {
    runAction(before => {
      const setup = before?.rounds ? before.setup : readSetup();
      return advanceArmedBout(before, setup, getRoster().weapons, {
        tactic: el('tactic').value, opponentTactic: el('enemyTactic').value,
        strike: el('strike').value, defence: el('defenceMove').value,
      }, Date.now());
    }, el('enemyTactic').value ? 'invalid' : 'chooseTactic');
  }

  function recordAdjustment() {
    runAction(before => adjustArmedBout(before, Object.fromEntries(ADJUSTMENTS.map(key =>
      [key, number(adjustmentId(key))])), Date.now()));
  }

  function reset() {
    const before = shownRun?.[id];
    status = null;
    if (!before?.setup) { loadSetup(); render(); return; }
    const data = { setup: { ...before.setup, player: before.player ?? before.setup.player }, history: before.history };
    store(data);
    loadSetup(data);
    render();
  }

  function updateControls() {
    const tactic = el('tactic').value;
    const ended = Boolean(shownRun?.[id]?.bout);
    el('strike').disabled = ended || !['direct', 'cautious'].includes(tactic);
    el('defenceMove').disabled = ended || !['cautious', 'defence'].includes(tactic);
  }

  function showLog(data) {
    el('log').innerHTML = (data?.log ?? []).map(row => {
      const style = row.opponentLoss > row.playerLoss ? 'bsim-log-success'
        : row.playerLoss > row.opponentLoss ? 'bsim-log-danger' : 'bsim-log-muted';
      const key = row.adjustment ? 'adjustment' : row.feintScore === null ? 'exchange' : 'feintExchange';
      const vars = row.adjustment ? row : { ...row, code: copy(row.code ?? 'noCode') };
      return '<div class="' + style + '">' + escapeHtml(copy(key, vars)) + '</div>';
    }).join('');
    el('history').innerHTML = [...(data?.history ?? [])].reverse().map(fight =>
      '<div>' + escapeHtml(formatDisplayDate(fight.ts)) + ' · '
      + escapeHtml(fight.enemy || copy('opponent')) + ' · ' + label(fight.result) + '</div>').join('');
  }

  function render() {
    if (!editor || currentBookId !== bookId) return;
    const run = currentPlaythrough();
    if (!run) return;
    if (shownRun !== run) {
      shownRun = run;
      status = null;
      loadSetup(run[id]);
    }
    const data = run[id];
    const active = Boolean(data?.rounds);
    const ended = Boolean(data?.bout);
    for (const control of el('setup').querySelectorAll('input, select')) control.disabled = active;
    editor.lock(active);
    el('adjustments').hidden = !active || ended;
    for (const key of ['advance', 'enemyTactic', 'tactic']) el(key).disabled = ended;
    updateControls();
    el('status').textContent = ended ? copy(data.bout) : status ?? copy('ready');
    el('totals').textContent = active ? copy('totals', {
      hero: data.player.endurance, enemy: data.opponentEndurance, reserve: data.reserve, aggression: data.aggression,
    }) : '';
    el('trapNote').textContent = active && data.setup.traps.length ? copy('trapNote', {
      traps: data.setup.traps.map(trap => copy(trap)).join(', '),
    }) : '';
    showLog(data);
  }

  function close() { el('overlay').classList.remove('active'); }
  function open() {
    render();
    el('overlay').classList.add('active');
  }

  function init() {
    if (el('overlay')) return;
    const weapons = getRoster().weapons.map(row => ({ value: row.id, label: row.name }));
    const overlay = document.createElement('div');
    overlay.id = id + '-overlay';
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `<div class="inv-modal bsim-modal bsim-compact-form" role="dialog" aria-modal="true" aria-labelledby="${id}-title">
      <header class="inv-modal-hdr"><span class="inv-modal-title" id="${id}-title">${label('title')}</span>
      <button type="button" class="inv-close-btn" id="${id}-close" aria-label="${escapeHtml(t('btn.close'))}">&times;</button></header>
      <div class="bsim-body"><div class="bsim-col bsim-col-left">
        <div id="${id}-setup"><details class="bsim-side" open><summary>${label('hero')}</summary>
          ${STATS.map(key => input(key, key === 'endurance' ? 1 : -99)).join('')}
          ${select('weapon', weapons.map(row => option(row.value, row.label)))}
        </details><div id="${id}-editor"></div><details class="bsim-side" open><summary>${label('boutSetup')}</summary>
          ${input('prestige', -99)}${input('aggression', -99)}
          ${select('limit', [option('10', copy('firstBlood10')), option('11', copy('firstBlood11')), option('death', copy('death'))])}
          ${TRAPS.map(key => `<label class="bsim-checkbox"><input type="checkbox" id="${id}-${key}"><span>${label(key)}</span></label>`).join('')}
        </details></div>
        ${select('tactic', choices(['direct', 'cautious', 'defence', 'feint']))}
        ${select('enemyTactic', [option('', copy('chooseTactic')), ...choices(TACTICS)])}
        ${select('strike', choices(['chop', 'cut', 'thrust']))}
        ${select('defenceMove', choices(['block', 'counter', 'deflect']))}
        <div class="bsim-btn-row">${button('advance')}${button('reset')}</div>
        <details id="${id}-adjustments" class="bsim-side" hidden><summary>${label('trapAdjustment')}</summary>
          ${ADJUSTMENTS.map(key => input(adjustmentId(key), key === 'loss' ? 0 : -9999)).join('')}
          ${button('record')}
        </details>
      </div><div class="bsim-col bsim-col-right">
        <div id="${id}-status" class="bsim-status" role="status" aria-live="polite"></div>
        <p id="${id}-totals"></p><p id="${id}-trapNote"></p><div id="${id}-log" class="bsim-log"></div>
        <details class="bsim-history"><summary>${label('history')}</summary>
          <div id="${id}-history" class="bsim-history-list"></div></details>
      </div></div></div>`;
    document.body.append(overlay);
    editor = createOpponentEditor({
      document, id, t, language, presets: getRoster().opponents,
      fields: [
        ...STATS.map(key => ({ key, label: copy(key), min: key === 'endurance' ? 1 : -99,
          max: 9999, defaultValue: DEFAULT_STATS[key] })),
        { key: 'weapon', label: copy('weapon'), options: weapons, defaultValue: weapons[0].value },
      ],
      onSelect: applyPreset,
    });
    editor.fixCount(true);
    el('editor').append(editor.element);
    el('setup').addEventListener('change', event => {
      if ([el('prestige'), el('mastery')].includes(event.target) || event.target.dataset.stat === 'mastery') updateOpening();
    });
    el('tactic').addEventListener('change', updateControls);
    const trigger = document.createElement('button');
    trigger.id = id + '-btn';
    trigger.style.display = 'none';
    trigger.innerHTML = shortcutLabel(t('battlesim.title'));
    trigger.setAttribute('aria-keyshortcuts', 'S');
    getPlayBtnRow().append(trigger);
    trigger.addEventListener('click', open);
    el('close').addEventListener('click', close);
    el('advance').addEventListener('click', advance);
    el('reset').addEventListener('click', reset);
    el('record').addEventListener('click', recordAdjustment);
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    registerPanelShortcut('KeyS', { getButton: () => trigger, getOverlay: () => overlay,
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(key => key !== overlay.id), open, close });
  }

  function setVisible(visible) {
    el('btn').style.display = visible ? '' : 'none';
    if (!visible) close();
  }
  return { init, render, setVisible };
}
