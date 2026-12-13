import { decorateOutcome, decorateHistory } from '../../outcome.js';
import { definition, fields } from './definition.js';
import { createState } from './state.js';
import { createCombat } from './combat.js';
import { createThresholdSetup } from '../../engines/threshold-setup.js';
import { currentPlaythrough, saveState, currentBookId } from "../../run-context.js";
import { getPlayBtnRow } from "../../../play/charsheet.js";
import { showAlert, showConfirm } from "../../../ui-helpers/confirm.js";
import { escapeHtml, registerPanelShortcut, shortcutLabel, ALL_PANEL_OVERLAY_IDS } from "../../../core/util.js";
import { t } from "../../../i18n.js";
import { KINGSPORT_FLAGS, KINGSPORT_PROFILES, getKingsportEncounters, createKingsportCharacter, createKingsportFight, rollKingsportRound, improviseKingsport } from "../../engines/kingsport.js";

export function connectKingsportPanel({ id: bookId, stateKey: ID, i18nPrefix }, getEncounters) {
  let customSetup;
  const simulatorContext = () => ({
    bookId, ID, getEncounters, customSetup, createKingsportCharacter, currentBookId, currentPlaythrough,
    encounterLabel, render, saveState, character, createKingsportFight, data, el, showAlert, showConfirm, tk, update,
  });
  const { data } = createState(simulatorContext);
  const { update, start } = createCombat(simulatorContext);

  const tk = (key, params) => t(`${i18nPrefix}.${key}`, params);
  const encounterLabel = section => tk('encounter_label', { enemy: getEncounters().find(entry => entry.section === section)?.name ?? tk(`enemy.${section}`), section });
  const el = key => document.getElementById(`${ID}-${key}`);

  const character = d => d.fight?.player ?? d.player;
  function close() { el('overlay')?.classList.remove('active'); }
  function open() {
    if (!data()) { showAlert(t('battlesim.no_active_playthrough')); return; }
    render(); el('overlay').classList.add('active');
  }

  function render() {
    if (!el('overlay')) return;
    const d = data(); if (!d) { close(); return; }
    const p = character(d), f = d.fight, active = f?.status === 'fighting';
    customSetup?.render();
    for (const key of fields) { if (document.activeElement !== el(key)) el(key).value = p[key]; el(key).disabled = active; }
    for (const key of KINGSPORT_FLAGS) { el(key).checked = !!p[key]; el(key).disabled = active; }
    el('profile').disabled = active;
    el('roll').disabled = !active;
    el('resource').disabled = !active || p.resources < 1 || f.spec.noResources;
    if (el('resource').disabled) el('resource').checked = false;
    el('card').disabled = !active || p.profile !== 'lola' || p.cardUsed;
    if (el('card').disabled) el('card').value = '';
    el('improvise').disabled = p.profile !== 'lola' || p.improvisations > 0 && p.resources < 1;
    el('used').textContent = p.profile === 'lola' ? tk('used', { card: tk(p.cardUsed ? 'yes' : 'no'), count: p.improvisations }) : '';
    el('status').textContent = active ? tk('round', { round: f.rounds.length + 1, target: f.spec.rounds[f.rounds.length].target }) : f?.status === 'unresolved' ? tk('unresolved') : f ? f.spec.custom ? tk(f.status) : tk('finished', { outcome: tk(f.status), section: f.destination }) : tk('pick');
    const selected = getEncounters().find(e => e.section === Number(el('encounter').value));
    el('rules').textContent = selected ? tk('targets', { targets: selected.rounds.map(r => r.target).join(' / ') }) : t('battlesim.editor.custom');
    if (f?.spec.custom && !active) el('status').textContent = tk(f.status);
    el('log').innerHTML = d.log.slice(-100).reverse().map(s => `<div>${escapeHtml(s)}</div>`).join('');
    el('history').innerHTML = d.history.slice(-50).reverse().map(h => `<div class="bsim-history-row">${escapeHtml(h.enemy)}: ${tk(h.outcome)}</div>`).join('');
    decorateOutcome(el('status'), f?.status);
    decorateHistory(el('history'), d.history.slice(-50).reverse());
  }
  function setVisible(value) {
    if (el('btn')) el('btn').style.display = value ? '' : 'none';
    if (!value) close();
  }
  function init() {
    if (el('overlay')) return;
    const options = keys => keys.map(k => `<option value="${k}">${tk(k)}</option>`).join('');
    const overlay = document.createElement('div'); overlay.id = `${ID}-overlay`; overlay.className = 'inv-overlay';
    overlay.innerHTML = `<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title">${tk('title')}</span><button id="${ID}-close" class="inv-close-btn" aria-label="${t('btn.close')}">&times;</button></div>
      <div class="bsim-body"><div class="bsim-col bsim-col-left"><div class="bsim-side"><div class="bsim-side-title">${tk('character')}</div>
      <label class="inv-edit-row">${tk('profile')}<select id="${ID}-profile" class="inv-edit-input">${options(Object.keys(KINGSPORT_PROFILES))}</select></label>
      ${fields.map(k => `<label class="inv-edit-row"><span class="inv-edit-label bsim-stat-label">${tk(k)}</span><input id="${ID}-${k}" class="inv-edit-input inv-qty-input" type="number" step="1" ${['clues','resources','doom'].includes(k) ? 'min="0"' : ''}></label>`).join('')}
      ${KINGSPORT_FLAGS.map(k => `<label class="inv-edit-row"><input id="${ID}-${k}" type="checkbox">${tk(k)}</label>`).join('')}
      <button id="${ID}-new" class="inv-add-btn">${tk('new_character')}</button><p id="${ID}-used"></p>
      <label class="inv-edit-row">${tk('increase')}<select id="${ID}-increase" class="inv-edit-input">${options(fields.slice(0,3))}</select></label>
      <label class="inv-edit-row">${tk('decrease')}<select id="${ID}-decrease" class="inv-edit-input">${options(['combat','intellect','willpower'])}</select></label>
      <button id="${ID}-improvise" class="inv-add-btn">${tk('improvise')}</button></div>
      <div class="bsim-side"><label class="inv-edit-row">${tk('encounter')}<select id="${ID}-encounter" class="inv-edit-input">${getEncounters().map(e => `<option value="${e.section}">${escapeHtml(encounterLabel(e.section))}</option>`).join('')}</select></label>
      <p id="${ID}-rules"></p><button id="${ID}-start" class="inv-add-btn">${tk('start')}</button><div id="${ID}-status" class="bsim-status"></div>
      <label class="inv-edit-row"><input id="${ID}-resource" type="checkbox">${tk('resource')}</label>
      <label class="inv-edit-row">${tk('card')}<select id="${ID}-card" class="inv-edit-input"><option value="">${tk('none')}</option>${options(KINGSPORT_FLAGS.slice(0,5))}</select></label>
      <button id="${ID}-roll" class="inv-add-btn">${tk('roll')}</button></div><p>${tk('note')}</p><p>${tk('profile_note')}</p><p>${tk('sheet_note')}</p></div>
      <div class="bsim-col bsim-col-right"><details class="bsim-history"><summary>${tk('history')}</summary><div id="${ID}-history" class="bsim-history-list"></div></details><div id="${ID}-log" class="bsim-log"></div></div></div></div>`;
    document.body.appendChild(overlay);
    customSetup = createThresholdSetup({document, id: ID, t, tk, encounters: getEncounters(), getRun: currentPlaythrough, getData: data});
    const btn = document.createElement('button'); btn.id = `${ID}-btn`; btn.innerHTML = shortcutLabel(t('battlesim.title')); btn.style.display = 'none';
    getPlayBtnRow().appendChild(btn); btn.addEventListener('click', open); el('close').addEventListener('click', close);
    let backdrop = false;
    overlay.addEventListener('mousedown', e => { backdrop = e.target === overlay; });
    overlay.addEventListener('click', e => { if (e.target === overlay && backdrop) close(); });
    registerPanelShortcut('KeyS', { getButton: () => btn, getOverlay: () => overlay, otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== `${ID}-overlay`), open, close });
    el('start').addEventListener('click', start); el('encounter').addEventListener('change', render);
    el('roll').addEventListener('click', () => {
      const d = data(); if (!d?.fight) return;
      const r = rollKingsportRound(d.fight, { resource: el('resource').checked, card: el('card').value }); if (!r) return;
      d.log.push(tk('result', { round:r.round, dice:r.dice.join(' + '), modifier:r.modifier, total:r.total, target:r.threshold, outcome:tk(r.success ? 'win' : 'loss') }) + (r.darkFuture ? ' ' + tk('dark_future') : '') + (r.crisis != null ? ' ' + tk('crisis', { die:r.crisis }) : ''));
      el('resource').checked = false; el('card').value = ''; update(d);
    });
    el('improvise').addEventListener('click', () => {
      const d = data(); if (!d) return;
      const result = improviseKingsport(character(d), el('increase').value, el('decrease').value);
      if (!result) { showAlert(tk('invalid')); return; }
      d.log.push(tk('improvised', { increase:tk(result.increase), decrease:tk(result.decrease) }) + (result.crisis != null ? ' ' + tk('crisis', { die:result.crisis }) : '')); update(d);
    });
    el('new').addEventListener('click', () => {
      const d = data(), run = currentPlaythrough(); if (!d) return;
      const profile = el('profile').value;
      showConfirm(tk('new_confirm'), () => {
        if (data() !== d || currentPlaythrough() !== run) return;
        d.player = createKingsportCharacter(profile); d.fight = null; update(d);
      });
    });
    for (const key of fields) el(key).addEventListener('change', () => {
      const d = data(); if (!d || d.fight?.status === 'fighting') return;
      const value = Number(el(key).value);
      if (!el(key).value.trim() || !Number.isSafeInteger(value) || ['clues','resources','doom'].includes(key) && value < 0) { showAlert(tk('invalid')); render(); return; }
      character(d)[key] = value; update(d);
    });
    for (const key of KINGSPORT_FLAGS) el(key).addEventListener('change', () => {
      const d = data(); if (!d || d.fight?.status === 'fighting') return;
      character(d)[key] = el(key).checked; update(d);
    });
  }
  return { init, render, setVisible };
}

export const { init, render, setVisible } = connectKingsportPanel(definition, getKingsportEncounters);
export { init as initSim557, render as renderSim557, setVisible as setSim557Visible };
