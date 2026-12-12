// Saved-state access and compatibility; UI and persistence callbacks are injected.
export function createState(getContext) {
// BEGIN EXTRACTED RULES
function data(){
  const { ID, bookId, combatOnly, character, currentBookId, currentPlaythrough, rules } = getContext();

  if(Number(currentBookId)!==bookId)return null;
  const run=currentPlaythrough();if(!run)return null;
  const d=run[ID]||={player:rules.createRealmCharacter(),fight:null,history:[],log:[]};
  if (combatOnly) return d;
  const path=run.path??[],from=Math.min(d.observedPathLength??path.length,path.length);
  for(const section of path.slice(from)){
    rules.realmVisit(character(d),section);
    if(d.fight)rules.settleRealmFight(d.fight);
  }
  d.observedPathLength=path.length;
  return d;
}
// END EXTRACTED RULES
  return { data };
}
