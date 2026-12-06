import { escapeHtml } from '../../../core/util.js';
import { decorateOutcome, renderHistory } from '../../outcome.js';
import { createRosterLoader } from '../../roster-data.js';
import { acceptRound, activeRule, allyAvailable, canExtend, customRule, fightResult, initialState,
  rememberResult, rollLoot, rollRound, startFight } from './state.js';

export function createCityCombatPanel({document, definition, t, getRun, getBookId, saveState,
  getButtonRow, registerShortcut, showConfirm, isReadOnly, apiFetch}) {
  const {id: bookId, stateKey: id, i18nPrefix, language} = definition;
  const text = (key, values) => t(i18nPrefix + '.' + key, values);
  const el = key => document.getElementById(id + '-' + key);
  let roster = [];
  let shownRun, shownSetup;
  const loadRoster = createRosterLoader(bookId, 'ENCOUNTERS', rows => { roster = rows; });
  const getState = () => Number(getBookId()) === bookId ? getRun()?.[id] ?? initialState() : null;
  const findRule = section => roster.find(rule => rule.section === section) ?? customRule;
  const nameOf = rule => rule.name?.[language] ?? text('custom');
  const button = (key, caption = key) => `<button class="bsim-action-btn" type="button" id="${id}-${key}">${escapeHtml(text(caption))}</button>`;
  const option = (value, label) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
  const row = (key, input) => `<label class="inv-edit-row" id="${id}-${key}-row"><span>${escapeHtml(text(key))}</span>${input}</label>`;
  const field = (key, contents, type = 'select') => type === 'select'
    ? `<select class="inv-edit-input" id="${id}-${key}">${contents}</select>`
    : `<input class="inv-edit-input" id="${id}-${key}" ${contents}>`;
  const check = key => `<label class="bsim-checkbox" id="${id}-${key}-row"><input type="checkbox" id="${id}-${key}"> ${escapeHtml(text(key))}</label>`;

  function update(change, expectedRun = getRun()) {
    const state = getState();
    if (!state || isReadOnly() || expectedRun !== getRun()) return;
    const next = structuredClone(state);
    if (change(next) === false) return;
    expectedRun[id] = next;
    saveState();
    render();
  }

  function close() { el('overlay')?.classList.remove('active'); }
  function open() {
    if (!getState()) return;
    render();
    el('overlay').classList.add('active');
  }

  function syncSetup(state, rule, runChanged) {
    if (runChanged || shownSetup !== state.preset) {
      el('encounter').value = state.preset;
      el('weapon').checked = true;
      el('cloak').checked = false;
      el('name').value = '';
      shownSetup = state.preset;
    }

    const fighting = state.fight && !state.fight.recorded;
    el('encounter').disabled = !!fighting;
    el('quarters').disabled = !!fighting;
    if (runChanged || document.activeElement !== el('quarters')) el('quarters').value = state.quarters;
    for (const key of ['name', 'weapon', 'cloak']) el(key).disabled = !!fighting;
    el('name-row').hidden = !!rule.section;
    el('cloak-row').hidden = !rule.cloakBypass;
    el('start').disabled = !!fighting;
  }

  function render() {
    const state = getState();
    if (!state || !el('overlay')) return;
    const run = getRun(), runChanged = shownRun !== run;
    shownRun = run;
    const rule = findRule(state.preset);
    syncSetup(state, rule, runChanged);
    const fight = state.fight;
    const result = fight && fightResult(fight);
    const pending = fight?.pending;
    el('rules').textContent = text(rule.scoring === 'coins' ? 'scores_coins' : 'scores_rounds', {
      rounds: rule.roundCount, coins: rule.coinsPerRound, wins: rule.required,
      side: text(rule.winningSide ?? 'heads'),
    });
    el('toss').disabled = !fight || result.finished || !!pending || fight.recorded;
    el('cancel').disabled = !fight || fight.recorded;
    el('accept').disabled = !pending;
    el('save').disabled = !result?.finished || fight.recorded;
    el('extend').disabled = !fight || !canExtend(fight);
    el('revive').disabled = !fight || fight.recorded || fight.noWeapon || result?.outcome !== 'loss';
    el('loot').disabled = !fight?.rule.postVictoryLoot || result?.outcome !== 'win' || !!fight.loot;
    el('ally-row').hidden = !pending || !allyAvailable(fight);
    el('force-row').hidden = !pending || fight.rule.scoring === 'coins';
    el('rolls').hidden = !pending;

    const display = values => values.map(value => text(value)).join(' · ');
    el('result').textContent = !fight ? '' : result.finished
      ? text(result.outcome, { section: result.outcome === 'escape' ? fight.rule.cloakBypass
        : (result.outcome === 'win' ? fight.rule.winSection : fight.rule.lossSection) ?? '—' })
      : text('round_status', { count: fight.rounds.length, rounds: activeRule(fight).roundCount });
    decorateOutcome(el('result'), result?.outcome);
    el('tally').textContent = !fight ? '' : text('tally', result);
    el('loot-result').textContent = !fight?.loot ? '' : text('loot_' + fight.loot.filter(face => face === 'heads').length);
    el('log').replaceChildren(...(fight?.rounds ?? []).map((round, index) => {
      const line = document.createElement('p');
      const prefix = text(round.won ? 'round_won' : 'round_lost', { n: index + 1, coins: display(round.flips) });
      const item = round.itemLost ? ' ' + text('item_' + round.itemLost) : '';
      line.className = round.won ? 'bsim-log-success' : 'bsim-log-danger';
      line.textContent = prefix + item;
      return line;
    }));
    renderHistory(el('history'), state.history.slice(-100).reverse(), entry =>
      `${entry.enemy} · ${text('history_' + entry.outcome)} · ${text('round_status', { count: entry.rounds, rounds: entry.rounds })}`);

    // Keep select nodes stable while editing a toss so the theme and focus stay intact.
    const dice = document.querySelectorAll(`#${id}-rolls select`);
    const values = pending ? [...pending.flips, ...pending.itemCheck] : [];
    for (const [index, control] of dice.entries()) {
      control.closest('label').hidden = index >= values.length;
      if (index < values.length) control.value = values[index];
    }
    if (!pending) {
      el('ally').checked = false;
      el('force').checked = false;
    }
  }

  function init() {
    if (el('overlay')) return;
    const overlay = document.createElement('div');
    overlay.id = id + '-overlay';
    overlay.className = 'inv-overlay';
    const faces = option('heads', text('heads')) + option('tails', text('tails'));
    const coin = index => `<label class="inv-edit-row"><span>${escapeHtml(text(index < 3 ? 'coin' : 'item_coin', { n: index < 3 ? index + 1 : index - 2 }))}</span>
      <select class="inv-edit-input" id="${id}-coin-${index}">${faces}</select></label>`;
    overlay.innerHTML = `<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr">
      <span class="inv-modal-title">${escapeHtml(definition.title)} · ${escapeHtml(t('battlesim.title'))}</span>
      <button type="button" class="inv-close-btn" id="${id}-close" aria-label="${escapeHtml(t('btn.close'))}">&times;</button></div>
      <div class="bsim-body"><div class="bsim-col bsim-col-left">
        ${row('encounter', field('encounter', option('', text('custom')) + roster.map(rule => option(rule.section, `${rule.section} · ${nameOf(rule)}`)).join('')))}
        ${row('name', field('name', 'maxlength="120"', 'input'))}
        ${row('quarters', field('quarters', 'type="number" min="0" max="1000000" step="1" value="0"', 'input'))}
        ${check('weapon')}${check('cloak')}
        <p id="${id}-rules"></p>
        <div class="bsim-btn-row">${button('start')}${button('cancel')}</div>
        <div class="bsim-btn-row">${button('toss')}${button('accept')}</div>
        <div id="${id}-rolls"><p>${escapeHtml(text('manual'))}</p>${Array.from({ length: 5 }, (_, i) => coin(i)).join('')}</div>
        ${check('ally')}${check('force')}
        <div class="bsim-btn-row">${button('extend')}${button('revive')}${button('loot')}${button('save')}</div>
      </div><div class="bsim-col bsim-col-right">
        <p id="${id}-result" role="status"></p><p id="${id}-tally"></p><p id="${id}-loot-result"></p>
        <div class="bsim-log" id="${id}-log"></div>
        <details class="bsim-history"><summary>${escapeHtml(text('history'))}</summary><div class="bsim-history-list" id="${id}-history"></div></details>
      </div></div></div>`;
    document.body.append(overlay);
    const launcher = document.createElement('button');
    launcher.id = id + '-btn';
    launcher.textContent = t('battlesim.title');
    launcher.style.display = 'none';
    getButtonRow().append(launcher);
    launcher.addEventListener('click', open);
    el('close').addEventListener('click', close);
    let backdrop = false;
    overlay.addEventListener('mousedown', event => { backdrop = event.target === overlay; });
    overlay.addEventListener('click', event => { if (backdrop && event.target === overlay) close(); });
    overlay.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
    registerShortcut({button: launcher, overlay, open, close});
    el('encounter').addEventListener('change', () => update(state => { state.preset = el('encounter').value; }));
    el('quarters').addEventListener('change', () => {
      const amount = el('quarters').valueAsNumber;
      update(state => { state.quarters = Number.isSafeInteger(amount) ? Math.min(1000000, Math.max(0, amount)) : 0; });
    });
    el('start').addEventListener('click', () => update(state => {
      if (state.fight && !state.fight.recorded) return false;
      const rule = findRule(state.preset);
      startFight(state, rule, { name: el('name').value.trim() || nameOf(rule),
        allowWeapon: el('weapon').checked, bypass: el('cloak').checked });
    }));
    el('toss').addEventListener('click', () => update(state => state.fight && rollRound(state.fight)));
    el('accept').addEventListener('click', () => update(state => {
      const {fight} = state;
      if (!fight?.pending) return false;
      return acceptRound(fight, el('ally').checked, !el('force-row').hidden && el('force').checked);
    }));
    for (const control of overlay.querySelectorAll(`#${id}-rolls select`)) {
      control.addEventListener('change', () => update(state => {
        const pending = state.fight?.pending;
        if (!pending) return false;
        const index = Number(control.id.split('-').at(-1));
        if (index < pending.flips.length) pending.flips[index] = control.value;
        else pending.itemCheck[index - pending.flips.length] = control.value;
      }));
    }
    el('extend').addEventListener('click', () => update(state => {
      if (!state.fight || !canExtend(state.fight)) return false;
      state.fight.extraRounds = true;
    }));
    el('loot').addEventListener('click', () => update(state => state.fight && rollLoot(state.fight)));
    el('save').addEventListener('click', () => update(state => state.fight && rememberResult(state)));
    el('cancel').addEventListener('click', () => {
      const run = getRun();
      const current = run?.[id];
      showConfirm(text('cancel_confirm'), () => update(state => {
        if (run?.[id] !== current || !state.fight || state.fight.recorded) return false;
        state.fight = null;
      }, run));
    });
    el('revive').addEventListener('click', () => update(state => {
      const fight = state.fight;
      if (!fight || fight.recorded || fight.noWeapon || fightResult(fight).outcome !== 'loss') return false;
      const result = fightResult(fight);
      state.quarters = result.quarters;
      startFight(state, fight.rule, { name: fight.name, allowWeapon: true });
    }));
    render();
  }

  function setVisible(visible) {
    if (el('btn')) el('btn').style.display = visible ? '' : 'none';
    if (!visible) close();
  }
  return { init, render, setVisible, loadData: () => loadRoster(apiFetch) };
}
