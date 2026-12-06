// runs.js - Internal play-screen module; use ../play.js externally.

import { state, viewingPt, setViewingPt, saveState, flushStateSaves, currentBookId, isValidSecId, currentPlaythrough, currentSection, apiFetch } from '../core/state.js';
import { network, visNodes } from '../graph.js';
import { t } from '../i18n.js';
import { instantiateLoadout } from '../equipment.js';
import { showAlert, showConfirm } from '../ui-helpers/confirm.js';
import { playContext } from './context.js';
import { render } from './render.js';
import { wouldAutoNav } from './navigation.js';
import { applyTraveler } from './traveler.js';

export function startPlaythrough(entrySection = null) {
  const sheet = state.charSheetTemplate
    ? JSON.parse(JSON.stringify(state.charSheetTemplate))
    : { fields: [] };
  const startSec = isValidSecId(entrySection) ? entrySection : (isValidSecId(state.startSection) ? state.startSection : 1);
  const { inventory: invTmpl, equipment: eqTmpl, equipmentVisible: eqVisTmpl } = instantiateLoadout();
  state.playthroughs.push({ path: [startSec], completed: false, result: null, undosUsed: 0, fastTravelsUsed: 0, startedAt: Date.now(), charSheet: sheet, inventory: invTmpl, equipment: eqTmpl, equipmentVisible: eqVisTmpl, diceState: { count: state.dicePrefs?.count ?? 2, die: state.dicePrefs?.die ?? 6, lastResult: null } });
  state.activePtIndex = state.playthroughs.length - 1;
  // Notify viewing changes after activating the new run so displays read its inventory/character.
  setViewingPt(null, true);
  saveState();
  render();
  const newPt     = state.playthroughs[state.activePtIndex];
  const focusSec  = newPt?.path.at(-1) ?? startSec;
  // Skip focus when auto-navigation owns the camera.
  if (network && !wouldAutoNav(focusSec, newPt)) {
    const bookState = state, focusNetwork = network;
    setTimeout(() => {
      if (state !== bookState || network !== focusNetwork || currentPlaythrough() !== newPt || currentSection() !== focusSec || wouldAutoNav(focusSec, newPt)) return;
      focusNetwork.focus(focusSec, { scale: Math.max(focusNetwork.getScale(), 1.2), animation: { duration: 400, easingFunction: 'easeInOutQuad' } });
    }, 50);
  }
}

// runIndex: the series-level run index being resumed. charSheet: the shared charsheet to apply.
export function startPortalRun(entrySection, runIndex, charSheet = null, traveler = null) {
  const entrySec = isValidSecId(entrySection) ? entrySection : (isValidSecId(state.startSection) ? state.startSection : 1);

  // Activate the specific run index (guaranteed to exist after series sync)
  let pt = state.playthroughs[runIndex];
  if (pt) {
    // Un-pause a portal-paused run, or activate a placeholder (path may be empty)
    pt.completed = false;
    pt.result    = null;
    delete pt.portalTarget;
    if (!pt.startedAt) pt.startedAt = Date.now(); // stamp first activation in this book
    state.activePtIndex = runIndex;
    if (!state.graph[entrySec]) state.graph[entrySec] = { choices: [], discovered: true };
    const wasEmpty = pt.path.length === 0;
    if (wasEmpty || pt.path[pt.path.length - 1] !== entrySec) pt.path.push(entrySec);
    if (wasEmpty) pt.portalEntry = true;
    if (!pt.inventory || !pt.equipment) {
      const { inventory: invTmpl, equipment: eqTmpl, equipmentVisible: eqVisTmpl } = instantiateLoadout();
      if (!pt.inventory) pt.inventory = invTmpl;
      if (!pt.equipment) { pt.equipment = eqTmpl; pt.equipmentVisible = eqVisTmpl; }
    }
    if (charSheet) pt.charSheet = JSON.parse(JSON.stringify(charSheet));
    applyTraveler(pt, traveler);
    // Notify after activating the run so display callbacks read current state.
    setViewingPt(null, true);
    saveState();
    render();
    if (network && !wouldAutoNav(entrySec, pt)) network.focus(entrySec, { animation: true, scale: 1.2 });
    return;
  }

  // Fallback: pad playthroughs to the required index and create a new run
  while (state.playthroughs.length <= runIndex) {
    const { inventory: invTmpl, equipment: eqTmpl, equipmentVisible: eqVisTmpl } = instantiateLoadout();
    state.playthroughs.push({ path: [], completed: false, result: null, undosUsed: 0, fastTravelsUsed: 0, startedAt: Date.now(), charSheet: { fields: [] }, inventory: invTmpl, equipment: eqTmpl, equipmentVisible: eqVisTmpl, diceState: { count: state.dicePrefs?.count ?? 2, die: state.dicePrefs?.die ?? 6, lastResult: null } });
  }
  pt = state.playthroughs[runIndex];
  pt.charSheet = JSON.parse(JSON.stringify(charSheet || state.charSheetTemplate || { fields: [] }));
  applyTraveler(pt, traveler);
  state.activePtIndex = runIndex;
  if (!state.graph[entrySec]) state.graph[entrySec] = { choices: [], discovered: true };
  pt.portalEntry = true;
  pt.path.push(entrySec);
  setViewingPt(null, true);
  saveState();
  render();
  if (network && !wouldAutoNav(entrySec, pt)) network.focus(entrySec, { animation: true, scale: 1.2 });
}

export function loadRun(index) {
  const pt = state.playthroughs[index];
  if (!pt) return;
  if (pt.completed && pt.result !== 'portal') {
    // Normally completed - view only
    setViewingPt(pt);
    state.activePtIndex = null;
    saveState();
    render();
  } else {
    // Placeholder or in-progress run
    state.activePtIndex = index;
    // Notify after activation so display callbacks read this run's state.
    setViewingPt(null, true);
    saveState();
    render();
    const sec = pt.path.length > 0 ? pt.path[pt.path.length - 1] : null;
    if (sec && network && visNodes?.get(sec) && !wouldAutoNav(sec, pt)) network.focus(sec, { animation: true, scale: 1.2 });
    if (playContext._onRunActivated) playContext._onRunActivated(index);
  }
}

export function deleteRun(index) {
  const bookState = state;
  const bookId = currentBookId;
  const pt = state.playthroughs[index];
  if (!pt) return;
  showConfirm(t('confirm.delete_run', { n: index + 1 }), async () => {
    // Confirmation must still refer to the same book and run slot.
    if (state !== bookState || state.playthroughs[index] !== pt) return;
    // Deleting the only run in an unmapped book looks like a reset in a canvas
    // snapshot. Send the run's identity so the server can delete it explicitly.
    const deletingLastRun = bookId && state.playthroughs.length === 1 && !Object.keys(state.graph || {}).length;
    if (deletingLastRun) {
      try {
        await flushStateSaves();
        if (state !== bookState || state.playthroughs[index] !== pt) return;
        const response = await apiFetch(`/api/books/${bookId}/state`, {
          method: 'PUT',
          body: JSON.stringify({ deleteLastRunStartedAt: pt.startedAt ?? null }),
        });
        if (!response.ok) throw new Error('Run deletion failed');
      } catch {
        if (state === bookState) showAlert(t('play.delete_run_failed'));
        return;
      }
      if (state !== bookState || state.playthroughs[index] !== pt) return;
    }
    if (viewingPt === pt) setViewingPt(null, true);
    state.playthroughs.splice(index, 1);
    if (state.activePtIndex === index) {
      state.activePtIndex = null;
    } else if (state.activePtIndex > index) {
      state.activePtIndex -= 1;
    }
    if (!deletingLastRun) saveState();
    if (playContext._owIsOpenWorld && playContext._owSeriesId !== null) {
      const seriesId = playContext._owSeriesId, onRunDeleted = playContext._onRunDeleted;
      await apiFetch(`/api/series/${seriesId}/runs/${index}`, { method: 'DELETE' }).catch(() => {});
      if (state !== bookState || playContext._owSeriesId !== seriesId || playContext._onRunDeleted !== onRunDeleted) return;
      if (onRunDeleted) onRunDeleted(index);
    }
    render();
  });
}
