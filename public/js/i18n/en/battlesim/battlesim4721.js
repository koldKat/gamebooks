// Use the English adventure log terms even when the interface is in another language.
const labels = {
  title:'Final Battle', strength:'Strength', energy:'Energy', player:'Erik', enemy:'Opponent',
  method:'Duel method', extended:'Long duel', quick:'Short duel',
  rules:'Enter your current Strength and Energy. Choose a version of Otar or enter your own opponent. Before the first blow, the weaker fighter loses Energy equal to the difference in Strength.',
  continueReader:'Return to the reader to adjust your Fame. Your position on the map stays where you left it.',
  start:'Start duel', roll:'Roll dice', cancel:'End duel',
  cancelConfirm:'End this duel? Neither a win nor a loss will be recorded.',
  invalid:'Check the scores and make sure the duel is still in progress.', ready:'Ready to fight.',
  adjustment:'Energy after comparing Strength', round:'Exchange', damage:'Energy lost',
  win:'Victory', loss:'Defeat', rescued:'Thorvald rescues you', dead:'Death', section:'Section', history:'Previous duels',
};
export default Object.fromEntries(Object.entries(labels).map(([key, value]) => ['battlesim4721.' + key, value]));
