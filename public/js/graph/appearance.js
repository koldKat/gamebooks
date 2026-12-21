import { COLORS } from '../core/constants.js';
import { state, viewingPt, currentPlaythrough, currentBookId, isTerminal, parseSecId, isSectionMapped } from '../core/state.js';
import { sectionLabel } from '../core/section-labels.js';
import { t } from '../i18n.js';
import { graphRuntime } from './runtime.js';
import { _effectiveStartSec, terminalChoiceOutline } from './helpers.js';

// ── Node appearance ─────────────────────────────────────────────────────────

function _darkenHex(hex) {
  const r = parseInt(hex.slice(1,3), 16);
  const g = parseInt(hex.slice(3,5), 16);
  const b = parseInt(hex.slice(5,7), 16);
  return `#${[r,g,b].map(c => Math.round(c*0.6).toString(16).padStart(2,'0')).join('')}`;
}

// Set both hover and highlight colors so vis-network cannot replace semantic fills with its defaults.
function _withHighlight(c) {
  const swatch = { background: c.background, border: c.border };
  return { ...c, highlight: swatch, hover: swatch };
}

export function nodeColor(secId) {
  const pt        = currentPlaythrough();
  const displayPt = pt || viewingPt;
  const path      = displayPt ? displayPt.path : [];
  const cur       = (pt && path.length) ? path[path.length - 1] : null;
  const finalNode = (displayPt && displayPt.completed && path.length)
    ? path[path.length - 1] : null;

  const hint = terminalChoiceOutline(state.graph[secId]?.choices);
  const borderFor = base => _withHighlight(hint ? { ...base, border: hint.border } : base);

  const startSec = _effectiveStartSec(displayPt);
  if (secId === startSec) return borderFor(COLORS.start);
  if (secId === cur) return borderFor(COLORS.current);
  if (secId === finalNode) {
    if (displayPt.result === 'success') return _withHighlight(COLORS.victory);
    if (displayPt.result === 'battle')  return _withHighlight(COLORS.battleDeath);
    return _withHighlight(COLORS.death);
  }

  // Determine base fill+border from normal rules
  let base;
  if (path.includes(secId)) {
    base = COLORS.visitedRun;
  } else if (!displayPt) {
    const ends          = state.playthroughs.filter(p =>
      p.completed && p.path.length && p.path[p.path.length - 1] === secId
    );
    const hasEndDeath   = ends.some(p => p.result === 'death');
    const hasEndBattle  = ends.some(p => p.result === 'battle');
    const hasEndVictory = ends.some(p => p.result === 'success');
    if ((hasEndDeath || hasEndBattle) && hasEndVictory) base = { background: '#b45309', border: '#f59e0b' };
    else if (hasEndDeath)   base = COLORS.death;
    else if (hasEndBattle)  base = COLORS.battleDeath;
    else if (hasEndVictory) base = COLORS.victory;
  }
  if (!base) {
    // Portal-only nodes count as mapped even without choices.
    base = hint || (isSectionMapped(secId) ? COLORS.mapped : COLORS.discovered);
  }

  // Custom color overrides base fill (not special states - those returned early above)
  const customColor = state.graph[secId]?.color;
  if (customColor) base = { background: customColor, border: _darkenHex(customColor) };

  // Keep the ending hint visible even on a visited or battle-marked section.
  if (hint) return borderFor(base);
  if (state.graph[secId]?.battle) {
    return _withHighlight({ background: base.background, border: COLORS.battleOutline.border });
  }

  return _withHighlight(base);
}

export function nodeLabel(secId) {
  const displayPt = currentPlaythrough() || viewingPt;
  const startSec  = _effectiveStartSec(displayPt);
  const label = String(sectionLabel(secId, currentBookId));
  return secId === startSec ? `${label}\nSTART` : label;
}

const titleText = new WeakMap();

export function nodeTitle(secId, portals, previousTitle) {
  const data = state.graph[secId];
  const lines = [];
  if (!data) {
    lines.push(t('node.unmapped', { n: sectionLabel(secId, currentBookId) }));
  } else {
    const choices  = data.choices.map(parseSecId);
    const real     = choices.filter(c => !isTerminal(c));
    const hasDeath = choices.includes(-1);
    const hasWin   = choices.includes(0);
    const parts    = [];
    if (real.length)  parts.push(t('node.goes_to', { list: real.map(c => sectionLabel(c, currentBookId)).join(', ') }));
    if (hasDeath)     parts.push(t('node.can_die'));
    if (hasWin)       parts.push(t('node.can_win'));
    lines.push(t('node.section', { n: sectionLabel(secId, currentBookId), parts: parts.join(' | ') }));
    if (data.battle)              lines.push(`Battle: ${t('node.battle')}`);
    if (data.priority === 'high') lines.push(`▲ ${t('ctx.priority.high')}`);
    if (data.priority === 'low')  lines.push(`▼ ${t('ctx.priority.low')}`);
    if (data.note) { lines.push('Note:'); data.note.split('\n').forEach(part => lines.push(part)); }
  }
  if (portals && portals.length) {
    lines.push('Portal destinations:');
    portals.forEach(p => {
      const bookName = graphRuntime._graphSeriesBooks.find(b => b.id === p.targetBookId)?.name ?? `Book #${p.targetBookId}`;
      lines.push(p.label || `⇒ ${bookName} ${p.targetSection}`);
    });
  }
  const textKey = JSON.stringify(lines);
  if (previousTitle && titleText.get(previousTitle) === textKey) return previousTitle;
  const el = document.createElement('div');
  titleText.set(el, textKey);
  lines.forEach((line, i) => {
    if (i > 0) el.appendChild(document.createElement('br'));
    el.appendChild(document.createTextNode(line));
  });
  return el;
}
