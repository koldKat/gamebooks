import { definition } from './definition.js';

export function createState(getContext, edition = definition) {
  function read() {
    const context = getContext();
    return Number(context.currentBookId) === edition.id ? context.currentPlaythrough()?.[edition.stateKey] ?? null : null;
  }
  function change(update) {
    const context = getContext(), run = context.currentPlaythrough();
    if (Number(context.currentBookId) !== edition.id || !run) return false;
    const original = run[edition.stateKey];
    const next = structuredClone(original ?? {schemaVersion: 1, character: null, fight: null, history: [], log: []});
    if (next.schemaVersion !== 1 || !Array.isArray(next.history) || !Array.isArray(next.log)) throw new RangeError('Unsupported simulator state');
    if (update(next)?.then) throw new TypeError('Synchronous updates only');
    if (next.fight) {
      next.character = structuredClone(next.fight.character);
      if (['win', 'loss', 'escape'].includes(next.fight.outcome) && !next.fight.recorded) {
        next.fight.recorded = true;
        next.history.push({enemy: next.fight.name, outcome: next.fight.outcome,
          ts: Math.max(Date.now(), (next.history.at(-1)?.ts ?? 0) + 1)});
      }
    }
    next.log = next.log.slice(-160);
    const live = getContext();
    if (Number(live.currentBookId) !== edition.id || live.currentPlaythrough() !== run
        || run[edition.stateKey] !== original) return false;
    run[edition.stateKey] = next;
    live.saveState();
    return true;
  }
  return {read, change};
}
