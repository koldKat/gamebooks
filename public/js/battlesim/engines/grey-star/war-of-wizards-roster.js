import { createRosterLoader } from '../../roster-data.js';

export function createWarOfWizardsRoster(bookId) {
  let COMBAT_TABLE = [], ENCOUNTER_RULES = {}, DEADLINES = {}, VICTORY_ROUTES = {};
  const loadRoster = createRosterLoader(bookId, 'ENCOUNTER_RULES', entries => {
    const table = entries.find(entry => entry.combatTable)?.combatTable;
    if (!Array.isArray(table) || table.length !== 10 || table.some(row => !Array.isArray(row) || row.length !== 13
        || row.some(cell => !Array.isArray(cell) || cell.length !== 2
          || cell.some(value => value !== 'K' && (!Number.isSafeInteger(value) || value < 0))))) {
      throw new Error('The original War of the Wizards combat table is missing or invalid');
    }
    if (entries.length !== 36) throw new Error('The War of the Wizards encounter roster is incomplete');
    COMBAT_TABLE = table;
    ENCOUNTER_RULES = Object.fromEntries(entries.map(entry => [entry.section, entry.rules]));
    DEADLINES = Object.fromEntries(entries.filter(entry => entry.rules.deadline).map(entry => [entry.section, entry.rules.deadline]));
    VICTORY_ROUTES = Object.fromEntries(entries.filter(entry => entry.rules.victoryRoutes).map(entry => [entry.section, entry.rules.victoryRoutes]));
  });
  const getRules = () => ({COMBAT_TABLE, ENCOUNTER_RULES, DEADLINES, VICTORY_ROUTES, NEIJJIN: []});
  return { loadRoster, getRules };
}
