// Saved-state access and compatibility; UI and persistence callbacks are injected.
export function createState(getContext) {
// BEGIN EXTRACTED RULES
function data() {
  const { ID, bookId, currentBookId, currentPlaythrough, rollInnsmouthCharacter } = getContext();

  if (Number(currentBookId) !== bookId) return null;
  const pt = currentPlaythrough();
  return pt ? pt[ID] ||= { player: rollInnsmouthCharacter(), fight: null, history: [], log: [] } : null;
}
// END EXTRACTED RULES
  return { data };
}
