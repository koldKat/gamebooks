const messages = {
  custom: 'Custom fight', name: 'Opponent name', encounter: 'Encounter', quarters: 'Quarters held',
  weapon: 'I can fight with the required weapon', cloak: 'Use the cloak to bypass this fight',
  heads: 'Heads', tails: 'Tails', coin: 'Combat coin {n}', item_coin: 'Item check coin {n}',
  start: 'Start fight', cancel: 'Cancel fight', toss: 'Toss coins', accept: 'Accept round',
  extend: 'Use a fruity drink', revive: 'Use a revival herb', loot: 'Toss for loot', save: 'Record result',
  manual: 'Change the faces if the book gives fixed results or allows an item to change a toss.',
  ally: 'Ask Umbrella Girl to turn this loss into a win', force: 'An item grants this round',
  scores_coins: '{rounds} rounds of {coins} coins. You need {wins} {side} in total.',
  scores_rounds: '{rounds} rounds of {coins} coins. Win {wins} rounds with a majority of {side}.',
  round_status: '{count}/{rounds} rounds played', tally: 'Rounds won: {wins} · Rounds lost: {losses} · Quarters left: {quarters}',
  win: 'Victory · Book destination: {section}', loss: 'Defeat · Book destination: {section}',
  escape: 'Fight bypassed · Book destination: {section}',
  round_won: 'Round {n} won · {coins}', round_lost: 'Round {n} lost · {coins}',
  item_first: 'Lose your first regular item.', item_last: 'Lose your last regular item.',
  history: 'Battle history', history_win: 'Won', history_loss: 'Lost',
  loot_0: 'No additional loot.', loot_1: 'Loot: Mysterious Mechanism.',
  loot_2: 'Loot: Revival Herb.', loot_3: 'Loot: Excel Energy Bar.',
  cancel_confirm: 'Cancel this fight and discard its unfinished result?',
};

export default Object.fromEntries(Object.entries(messages).map(([key, value]) => ['battlesim154.' + key, value]));
