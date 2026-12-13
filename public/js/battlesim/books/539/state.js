// Saved-state access and compatibility; UI and persistence callbacks are injected.
export function createState(getContext) {
// BEGIN EXTRACTED RULES
function data() {
  const { ID, bookId, currentBookId, currentPlaythrough, rules } = getContext();

  if (Number(currentBookId) !== bookId) return null;
  const run = currentPlaythrough();
  return run ? run[ID] ||= { player:rules.createShadowsCharacter(),fight:null,history:[],log:[] } : null;
}
// END EXTRACTED RULES
  return { data };
}
