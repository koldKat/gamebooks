import { createOpponentEditor } from '../../opponents.js';
import { decorateOutcome, decorateHistory } from '../../outcome.js';

import { laregodPoints, laregodOpponent, startLaregodFight, laregodRound } from './core.js';

const defaultRules = {
  equipmentKeys:['sword', 'mail', 'dagger', 'scimitar', 'success', 'stone'],
  contexts:() => ['yard', 'market', 'guard', 'manual'],
  opponents:['other', 'wingrugur', 'butchersword'],
  presetOpponents:['wingrugur', 'butchersword', 'other'],
  points:laregodPoints, opponent:laregodOpponent, start:startLaregodFight, round:laregodRound,
  contextLabel:(key, tk) => tk('context.' + key), hasRandomEnemy:() => true,
};
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createLaregodHousePanel({ document, t, getRun, getBookId, saveState, showAlert,
  showConfirm, getButtonRow, registerShortcut = () => {},
  definition = {id:644,stateKey:'sim644',i18nPrefix:'battlesim644',language:'bg'}, rules = defaultRules }) {
  const {equipmentKeys, opponents} = rules;
  const ID = definition.stateKey;
  const tk = (key, params) => t(definition.i18nPrefix + '.' + key, params);
  const el = key => document.getElementById(ID + '-' + key);
  let shownRun, opponentEditor;
  const busy = d => d?.fight?.status === 'fighting';
  function data() {
    if (Number(getBookId()) !== definition.id) return null;
    const run = getRun();
    return run ? run[ID] ||= { setup: {}, fight: null, history: [], log: [] } : null;
  }
  function close() { el('overlay')?.classList.remove('active'); }
  function open() {
    if (!data()) { showAlert(t('battlesim.no_active_playthrough')); return; }
    render(); el('overlay').classList.add('active');
  }
  function number(key) {
    const text = el(key).value.trim(), value = Number(text);
    if (!text || !Number.isSafeInteger(value) || value < 0 || value > 1000000) throw new RangeError('Invalid random number');
    return value;
  }
  function snapshot(d) {
    d.setup = Object.fromEntries([...el('setup').querySelectorAll('input,select')].map(field =>
      [field.id, field.type === 'checkbox' ? field.checked : field.value]));
  }
  function action(update) {
    const run = getRun(), original = data();
    if (!original) return;
    try {
      const d = structuredClone(original);
      update(d);
      if (run !== getRun() || Number(getBookId()) !== definition.id) return;
      if (d.fight && !d.fight.recorded && ['win', 'loss'].includes(d.fight.status)) {
        d.fight.recorded = true;
        d.history.push({ enemy: d.encounter, outcome: d.fight.status,
          ts: Math.max(Date.now(), (d.history.at(-1)?.ts ?? 0) + 1) });
      }
      if(Array.isArray(d.logTones)){d.logTones.length=d.log.length;d.logTones=d.logTones.slice(-100);}
      d.log = d.log.slice(-100);
      run[ID] = d; saveState(); render();
    } catch (_) { showAlert(tk('invalid')); }
  }
  function start(d) {
    if (busy(d)) return;
    const context = el('context').value;
    const equipment = Object.fromEntries(equipmentKeys.map(key => [key, el(key).checked]));
    d.manualRandom = el('manualRandom').checked;
    d.fight = rules.start(context, { equipment, opponent: el('opponent').value,
      enemyNumber: d.manualRandom && rules.hasRandomEnemy(context) ? number('enemyNumber') : undefined,
      opponents: context === 'manual' ? opponentEditor.read() : undefined });
    if (context === 'manual') d.customOpponents=opponentEditor.snapshot();
    d.encounter = d.fight.custom ? d.fight.displayName || tk('opponent.other') :
      context === 'manual' ? tk('opponent.' + d.fight.opponent) : rules.contextLabel(context, tk);
    snapshot(d);
    d.log.push(tk('started', { enemy: d.encounter, player: d.fight.player.points,
      opponent: d.fight.enemy.points, number: d.fight.enemyNumber ?? '—' }));
  }
  function step(d) {
    const options = { number: d.manualRandom ? number('number') : undefined };
    if (d.fight.awaitingNext && rules.nextOpponent) {
      d.fight = rules.nextOpponent(d.fight, options);
      d.log.push(tk('nextStarted', {n:d.fight.enemyIndex + 1, total:d.fight.encounter.count,
        player:d.fight.player.points, opponent:d.fight.enemy.points, number:d.fight.enemyNumber}));
      return;
    }
    const result = rules.round(d.fight, options);
    d.fight = result.fight;
    d.log.push(tk('round', { n: d.fight.round, number: result.number, player: result.playerRating,
      enemy: result.enemyRating, playerLoss: result.playerLoss, enemyLoss: result.enemyLoss }));
    d.logTones??=[];d.logTones.length=d.log.length;
    d.logTones[d.log.length-1]=result.playerLoss?'danger':result.enemyLoss?'success':'muted';
    if (d.fight.awaitingNext) d.log.push(tk('nextReady'));
    else if (!busy(d)) d.log.push(tk('status.' + d.fight.status));
  }
  function render() {
    if (!el('overlay')) return;
    const d = data();
    if (!d) { shownRun = undefined; close(); return; }
    if (shownRun !== getRun()) {
      shownRun = getRun();
      for (const field of el('setup').querySelectorAll('input,select')) {
        if (field.type === 'checkbox') field.checked = d.setup[field.id] ?? field.defaultChecked;
        else field.value = d.setup[field.id] ?? (field.tagName === 'SELECT' ? field.options[0].value : field.defaultValue);
      }
      opponentEditor.set(d.customOpponents ?? [{points:40,endurance:10,playerPoints:20,playerEndurance:10}]);
      el('number').value = '0';
    }
    const active = busy(d), f = d.fight;
    opponentEditor.element.hidden = el('context').value !== 'manual';
    opponentEditor.lock(active);
    for (const field of el('setup').querySelectorAll('input,select')) field.disabled = active;
    el('manualOpponent').hidden = rules.customOnly || el('context').value !== 'manual';
    el('enemyNumberRow').hidden = !el('manualRandom').checked || !rules.hasRandomEnemy(el('context').value);
    el('manualRound').hidden = !active || !d.manualRandom;
    el('number').disabled = !active || !d.manualRandom;
    el('start').disabled = active; el('attack').disabled = !active; el('cancel').disabled = !active;
    const context = el('context').value;
    const opponent = rules.opponent(context, el('opponent').value);
    const equipment = Object.fromEntries(equipmentKeys.map(key => [key, el(key).checked]));
    if (rules.bonus) {
      for (const key of equipmentKeys) {
        const label = el(key).parentElement, bonus = rules.bonus(context, key);
        label.hidden = !bonus;
        label.lastChild.textContent = tk(key) + (bonus ? ' (+' + bonus + ')' : '');
      }
      el('equipment').hidden = context === 'manual';
      el('attack').textContent = tk(f?.awaitingNext ? 'nextOpponent' : 'attack');
      el('numberRow').firstChild.textContent = tk(f?.awaitingNext ? 'enemyNumber' : 'number');
    }
    el('points').textContent = tk('points', { n: f && active ? f.player.points : rules.points(equipment, opponent, context) });
    el('status').textContent = f ? tk('status.' + f.status) + ' | ' + tk('health', {
      player: f.player.endurance, enemy: f.enemy.endurance }) : tk('ready');
    el('log').innerHTML = d.log.slice().reverse().map((line,index) => {
      const tone=d.logTones?.[d.log.length-1-index];
      return '<div class="bsim-log-'+(['success','danger','accent','muted'].includes(tone)?tone:'muted')+'">'+escape(line)+'</div>';
    }).join('');
    el('history').innerHTML = d.history.slice(-30).reverse().map(h => `<div>${escape(h.enemy)} | ${escape(tk('status.' + h.outcome))}</div>`).join('');
    decorateOutcome(el('status'),f?.status);
    decorateHistory(el('history'),d.history.slice(-30).reverse());
  }
  const check = key => `<label class="bsim-checkbox"><input type="checkbox" id="${ID}-${key}">${escape(tk(key))}</label>`;
  const button = key => `<button class="bsim-action-btn" type="button" id="${ID}-${key}">${escape(tk(key))}</button>`;
  const input = key => `<label class="inv-edit-row" id="${ID}-${key}Row">${escape(tk(key))}<input class="inv-edit-input" type="number" min="0" max="1000000" step="1" value="0" id="${ID}-${key}"></label>`;
  function init() {
    if (el('overlay')) return;
    const overlay = document.createElement('div');
    overlay.id = ID + '-overlay'; overlay.className = 'inv-overlay';
    overlay.innerHTML = `<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title">${escape(tk('title'))}</span><button class="inv-close-btn" id="${ID}-close" aria-label="${escape(t('btn.close'))}">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"><div id="${ID}-setup"><p>${escape(tk('note'))}</p><label class="inv-edit-row">${escape(tk('context'))}<select class="inv-edit-input" id="${ID}-context">${rules.contexts().map(key => `<option value="${key}">${escape(rules.contextLabel(key, tk))}</option>`).join('')}</select></label><label class="inv-edit-row" id="${ID}-manualOpponent">${escape(tk('opponent'))}<select class="inv-edit-input" id="${ID}-opponent">${opponents.map(key => `<option value="${key}">${escape(tk('opponent.' + key))}</option>`).join('')}</select></label><div class="bsim-side" id="${ID}-equipment"><div class="bsim-side-title">${escape(tk('equipment'))}</div>${equipmentKeys.map(check).join('')}<div id="${ID}-points"></div></div>${check('manualRandom')}<p>${escape(tk('randomNote'))}</p>${input('enemyNumber')}</div><div class="bsim-btn-row">${button('start')}${button('cancel')}${button('attack')}</div><div id="${ID}-manualRound">${input('number')}</div><div class="bsim-status" id="${ID}-status"></div></div><div class="bsim-col bsim-col-right"><details class="bsim-history"><summary>${escape(tk('history'))}</summary><div class="bsim-history-list" id="${ID}-history"></div></details><div class="bsim-log" id="${ID}-log"></div></div></div></div>`;
    document.body.appendChild(overlay);
    opponentEditor=createOpponentEditor({document,id:ID,t,language:definition.language,
      fields:[{key:'points',max:10000030},{key:'endurance',min:1,max:10000},{key:'playerPoints',max:10000030},{key:'playerEndurance',min:1,max:10000}].map(f=>({...f,label:tk('manual.'+f.key)})),
      presets:(rules.presetOpponents ?? opponents).map(key=>({displayName:tk('opponent.'+key),endurance:10,playerEndurance:10})),
    });
    opponentEditor.fixCount(true);el('manualOpponent').after(opponentEditor.element);
    const btn = document.createElement('button');
    btn.id = ID + '-btn'; btn.textContent = t('battlesim.title'); btn.style.display = 'none';
    getButtonRow().appendChild(btn); btn.addEventListener('click', open);
    el('close').addEventListener('click', close);
    let backdrop = false;
    overlay.addEventListener('mousedown', event => { backdrop = event.target === overlay; });
    overlay.addEventListener('click', event => { if (backdrop && event.target === overlay) close(); });
    overlay.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } });
    registerShortcut({ button: btn, overlay, open, close });
    el('setup').addEventListener('change', () => { if (!busy(data())) action(snapshot); });
    el('start').addEventListener('click', () => action(start));
    el('attack').addEventListener('click', () => action(step));
    el('cancel').addEventListener('click', () => {
      const run = getRun(), original = data();
      if (!busy(original)) return;
      showConfirm(tk('cancelConfirm'), () => {
        if (run === getRun() && original === data()) action(d => { if (busy(d)) d.fight.status = 'cancelled'; });
      });
    });
  }
  return { init, render, setVisible(visible) {
    const btn = el('btn'); if (btn) btn.style.display = visible ? '' : 'none'; if (!visible) close();
  } };
}
