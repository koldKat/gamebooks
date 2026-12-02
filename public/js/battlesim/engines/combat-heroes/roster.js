import { createRosterLoader } from '../../roster-data.js';

const books = new Map();

function getRoster(bookId) {
  if (!books.has(bookId)) {
    const roster = {};
    roster.load = createRosterLoader(bookId, 'COMBAT_HEROES_DUEL', entries => {
      const [book] = entries;
      if (entries.length !== 1 || book.closeGrid?.length !== 10 || book.bowGrid?.length !== 19
          || book.closeGrid.some(row => row.length !== 10) || book.bowGrid.some(row => row.length !== 11)
          || book.fireSkillBands?.length !== 11 || !book.startingValues || !book.opponents?.length
          || ['close', 'bow'].some(mode => book.criticalHitRows?.[mode]?.length !== 19
            || book.criticalHitEffects?.[mode]?.length !== 19)) {
        throw new Error('Incomplete Combat Heroes rules');
      }
      roster.rules = book;
    });
    books.set(bookId, roster);
  }
  return books.get(bookId);
}

export function createCombatHeroesRosters(bookId, opponentId, { allowSingleBook = false } = {}) {
  const book = getRoster(bookId);
  const opponent = getRoster(opponentId);
  return {
    getRules: () => book.rules,
    getOpponentRules: () => opponent.rules,
    loadRoster: fetcher => Promise.all([
      book.load(fetcher),
      opponent.load(fetcher).catch(error => {
        if (!allowSingleBook) throw error;
      }),
    ]),
  };
}
