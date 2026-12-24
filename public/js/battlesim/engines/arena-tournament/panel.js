import { currentBookId, currentPlaythrough, saveState } from '../../run-context.js';
import { createOpponentEditor } from '../../opponents.js';
import { ALL_PANEL_OVERLAY_IDS, escapeHtml, registerPanelShortcut, shortcutLabel } from '../../../core/util.js';
import { formatDisplayDate } from '../../../core/date-format.js';
import { t } from '../../../i18n.js';
import { getPlayBtnRow } from '../../../play/charsheet.js';
import { resolveArenaRound, STYLE_GROUPS } from './combat.js';

const STYLES = STYLE_GROUPS.flat();
const TECHNIQUES = ['power', 'reach', 'counter', 'block', 'evade', 'slip', 'probe', 'lure', 'disguise'];
const TACTICS = [1, 2, 3, 4, 5, 6];
const ATTRIBUTES = ['strength', 'agility', 'speed'];
const PLAYER_FIELDS = [...ATTRIBUTES, 'martialArts', 'endurance'];

export function createArenaTournamentPanel(definition, opponents) {
  const { id: bookId, stateKey: id, language } = definition;
  const copy = (key, vars) => t('battlesim.arena.' + (language === 'bg' ? 'bg.' : '') + key, vars);
  const label = key => escapeHtml(copy(key));
  const el = key => document.getElementById(`${id}-${key}`);
  const option = (value, text) => `<option value="${escapeHtml(value)}">${escapeHtml(text)}</option>`;
  const select = (name, choices) => `<label class="inv-edit-row"><span>${label(name)}</span>
    <select class="inv-edit-input" id="${id}-${name}">${choices.join('')}</select></label>`;
  const button = name => `<button type="button" class="bsim-action-btn" id="${id}-${name}">${label(name)}</button>`;
  const defaultPlayer = { strength: 6, agility: 6, speed: 6, martialArts: 6, endurance: 20,
    mainStyle: 'judo', knownStyles: [] };
  let editor, shownRun, status;

  function readSetup() {
    const fields = PLAYER_FIELDS.map(key => el(key));
    if (fields.some(input => !input.checkValidity())) throw new RangeError();
    const mainStyle = el('mainStyle').value;
    const knownStyles = [el('knownOne').value, el('knownTwo').value].filter(Boolean);
    if (knownStyles.includes(mainStyle) || new Set(knownStyles).size !== knownStyles.length) throw new RangeError();
    const opponent = editor.read()[0];
    if (opponent.displayName !== opponent.name) {
      delete opponent.scoreModifier;
      delete opponent.strengthStyle;
      delete opponent.strengthBonus;
      delete opponent.openingTactic;
    }
    return {
      player: { ...Object.fromEntries(fields.map((input, i) => [PLAYER_FIELDS[i], input.valueAsNumber])), mainStyle, knownStyles },
      opponent,
      pact: el('pact').checked,
    };
  }

  function loadSetup(data) {
    const setup = data?.setup;
    const player = setup?.player ?? defaultPlayer;
    for (const key of PLAYER_FIELDS) el(key).value = player[key];
    el('mainStyle').value = player.mainStyle;
    el('knownOne').value = player.knownStyles[0] ?? '';
    el('knownTwo').value = player.knownStyles[1] ?? '';
    el('tactic').value = data?.nextTactic ?? setup?.opponent.openingTactic ?? 1;
    el('pact').checked = Boolean(setup?.pact);
    editor.set(setup?.opponent ? [setup.opponent] : []);
  }

  function store(data) {
    const run = currentPlaythrough();
    if (run !== shownRun) return;
    run[id] = data;
    saveState();
    render();
  }

  function showResult(data) {
    const active = Boolean(data?.record?.rounds);
    for (const input of el('setup').querySelectorAll('input, select')) input.disabled = active;
    editor.lock(active);
    el('advance').disabled = Boolean(data?.bout);
    el('tactic').disabled = Boolean(data?.bout);
    el('move').disabled = Boolean(data?.bout);
    el('status').textContent = status ?? (data?.bout ? copy(data.bout) : copy('ready'));
    el('totals').textContent = active ? copy('totals', {
      n: data.record.rounds, wins: data.record.wins, losses: data.record.losses,
      endurance: data.player.endurance, strength: data.player.strength,
      agility: data.player.agility, speed: data.player.speed,
    }) : '';
    el('log').innerHTML = (data?.log ?? []).map(row => {
      const css = row.outcome === 'win' ? 'bsim-log-success' : row.outcome === 'loss' ? 'bsim-log-danger' : 'bsim-log-muted';
      const score = row.opponentTotal === null ? '' : ` (${row.playerTotal} / ${row.opponentTotal})`;
      return `<div class="${css}">${escapeHtml(copy('round', {n: row.number, result: copy(row.outcome)}))}${score}</div>`;
    }).join('');
    el('history').innerHTML = [...(data?.history ?? [])].reverse().map(fight =>
      `<div>${escapeHtml(formatDisplayDate(fight.ts))} · ${escapeHtml(fight.enemy)} · ${label(fight.result)}</div>`).join('');
  }

  function advance() {
    const data = shownRun?.[id];
    if (data?.bout) return;
    let setup;
    try {
      setup = data?.record?.rounds ? data.setup : readSetup();
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      status = copy('invalid');
      render();
      return;
    }
    const result = resolveArenaRound({
      player: data?.player ?? setup.player, opponent: setup.opponent, pact: setup.pact,
      moveId: el('move').value, tacticNumber: Number(el('tactic').value),
      record: data?.record ?? { rounds: 0, wins: 0, losses: 0 },
    });
    if (result.outcome === 'unspecified') {
      status = copy('unspecified', { n: result.playerTotal });
      render();
      return;
    }
    const history = [...(data?.history ?? [])];
    if (result.bout) {
      const ts = Math.max(Date.now(), (history.at(-1)?.ts ?? 0) + 1);
      history.push({ ts, enemy: setup.opponent.displayName || copy('opponent'),
        outcome: result.bout, result: result.bout });
    }
    status = result.nextTactic === null && !result.bout ? copy('chooseTactic') : null;
    if (result.nextTactic !== null) el('tactic').value = result.nextTactic;
    store({ ...result, setup, history: history.slice(-50), log: [...(data?.log ?? []), {
      number: result.record.rounds, outcome: result.outcome,
      playerTotal: result.playerTotal, opponentTotal: result.opponentTotal,
    }] });
  }

  function reset() {
    const previous = shownRun?.[id];
    const current = previous?.setup;
    status = null;
    if (!current) return;
    // Keep the hero’s current scores for a later bout, with equipment and recovery chosen in the reader.
    const setup = { ...current, player: previous.player };
    loadSetup({ setup });
    store({ setup, history: previous.history });
  }

  function close() { el('overlay').classList.remove('active'); }
  function open() {
    render();
    el('overlay').classList.add('active');
  }
  function render() {
    if (!editor || currentBookId !== bookId) return;
    const run = currentPlaythrough();
    if (shownRun !== run) {
      shownRun = run;
      status = null;
      loadSetup(run[id]);
    }
    showResult(run[id]);
  }
  function init() {
    if (el('overlay')) return;
    const styles = STYLES.map(style => option(style, copy(style)));
    const knownOptions = [option('', copy('none')), ...styles];
    const overlay = document.createElement('div');
    overlay.id = `${id}-overlay`;
    overlay.className = 'inv-overlay';
    overlay.innerHTML = `<div class="inv-modal bsim-modal bsim-compact-form" role="dialog" aria-modal="true" aria-labelledby="${id}-title">
      <header class="inv-modal-hdr"><span class="inv-modal-title" id="${id}-title">${label('title')}</span>
      <button type="button" class="inv-close-btn" id="${id}-close" aria-label="${escapeHtml(t('btn.close'))}">&times;</button></header>
      <div class="bsim-body"><div class="bsim-col bsim-col-left">
        <details id="${id}-setup" class="bsim-side" open><summary>${label('hero')}</summary>
          ${PLAYER_FIELDS.map(key => `<label class="inv-edit-row"><span>${label(key)}</span>
            <input id="${id}-${key}" class="inv-edit-input" type="number" min="${key === 'endurance' ? 0.5 : -30}"
              max="99" step="${key === 'endurance' ? 0.5 : 1}" required autocomplete="off"></label>`).join('')}
          ${select('mainStyle', styles)}${select('knownOne', knownOptions)}${select('knownTwo', knownOptions)}
          <label class="bsim-checkbox"><input type="checkbox" id="${id}-pact"><span>${label('pact')}</span></label>
        </details><div id="${id}-editor"></div>
        ${select('move', TECHNIQUES.map(move => option(move, copy(move))))}
        ${select('tactic', TACTICS.map(number => option(number, copy('tacticOption', { n: number, name: copy(
          number <= 2 ? 'attack' : number <= 4 ? 'defend' : 'feint',
        ) }))))}
        <div class="bsim-btn-row">${button('advance')}${button('reset')}</div>
      </div><div class="bsim-col bsim-col-right">
        <div id="${id}-status" class="bsim-status" role="status" aria-live="polite"></div>
        <p id="${id}-totals"></p><div id="${id}-log" class="bsim-log"></div>
        <details class="bsim-history"><summary>${label('history')}</summary>
          <div id="${id}-history" class="bsim-history-list"></div></details>
      </div></div></div>`;
    document.body.append(overlay);
    editor = createOpponentEditor({
      document, id, t, language, presets: opponents(),
      fields: ATTRIBUTES.map(key => ({ key, label: copy(key), min: 0, max: 99, defaultValue: 6 })),
      onSelect: entry => { el('tactic').value = entry.openingTactic; },
    });
    editor.fixCount(true);
    el('editor').append(editor.element);
    const trigger = document.createElement('button');
    trigger.id = `${id}-btn`;
    trigger.style.display = 'none';
    trigger.innerHTML = shortcutLabel(t('battlesim.title'));
    trigger.setAttribute('aria-keyshortcuts', 'S');
    getPlayBtnRow().append(trigger);
    trigger.addEventListener('click', open);
    el('close').addEventListener('click', close);
    el('advance').addEventListener('click', advance);
    el('reset').addEventListener('click', reset);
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
