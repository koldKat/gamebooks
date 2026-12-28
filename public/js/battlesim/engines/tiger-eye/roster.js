import { createRosterLoader } from '../../roster-data.js';
import { createTigerEngine } from '../tiger-eye.js';

export function createTigerRoster(bookId) {
  const RIVALS = [];
  const RIVAL_RULES = {};
  const RIVAL_LABELS = {};
  const COMMON_RULES = {};
  const SPECIAL2 = [];
  const loadRoster = createRosterLoader(bookId, 'RIVALS', rows => {
    if (rows.some(row => !row.support?.legacy || !row.support?.source || !row.support?.labels)) throw new Error('Incomplete Tiger Eye settings');
    const common = rows.find(row => row.support.common)?.support.common;
    if (!common) throw new Error('Incomplete Tiger Eye routes');
    Object.assign(RIVAL_RULES, Object.fromEntries(rows.map(row => [row.id, row.support])));
    Object.assign(RIVAL_LABELS, Object.fromEntries(rows.map(row => [row.id, row.support.labels])));
    Object.assign(COMMON_RULES, common);
    SPECIAL2.push(...rows.filter(row => Number.isInteger(row.support.specialOrder)).sort((a,b) => a.support.specialOrder - b.support.specialOrder).map(row => row.id));
    RIVALS.push(...rows.map(({support,...row}) => row));
  });
  const rules = { RIVAL_RULES, RIVAL_LABELS, COMMON_RULES };
  return { RIVALS, SPECIAL2, loadRoster, ...rules, ...createTigerEngine(rules) };
}
