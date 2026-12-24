// Match the printed English terms in both versions of Ragnar’s duel.
const labels = {
  title:'Erik’s Duels', strength:'Strength', energy:'Energy', player:'Erik', enemy:'Opponent',
  enemyBase:'Opponent’s total', strengthFactor:'Strength multiplier', energyFactor:'Energy multiplier',
  method:'Duel method', opposed:'Knut and tournament duels', quick:'Ragnar: short fight', extended:'Ragnar: long fight',
  rules:'Enter your scores. Choose a preset or enter your own opponent. In the long fight with Ragnar, the weaker fighter loses Energy equal to the difference in Strength each time you return to section 320.',
  continueReader:'Return to the reader to apply any other rewards or penalties. Only combat scores are saved here. Your position on the map stays where you left it.',
  start:'Start duel', roll:'Roll dice', cancel:'End duel',
  cancelConfirm:'End this duel? Neither a win nor a loss will be recorded.',
  invalid:'Check your scores and make sure the duel is still in progress.', ready:'Ready to fight.',
  adjustment:'Energy after comparing Strength', round:'Exchange', damage:'Energy lost',
  ambiguous:'Section 325 gives two outcomes for the same condition. When Ragnar’s total is higher, choose which of the two printed outcomes to follow.',
  win:'Victory', loss:'Defeat', dead:'Death', section:'Section', history:'Previous duels',
};
export default Object.fromEntries(Object.entries(labels).map(([key, value]) => ['battlesim4722.' + key, value]));
