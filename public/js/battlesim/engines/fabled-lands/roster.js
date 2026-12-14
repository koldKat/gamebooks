import { createRosterLoader } from '../../roster-data.js';

export function createFabledRoster(bookId) {
  const fights = [];
  const seaChecks = {};
  const rules = {};
  const loadRoster = createRosterLoader(bookId, 'FIGHTS', rows => {
    const support = rows.find(row => row.support)?.support;
    if (!support?.seaChecks || !support.rules) throw new Error('Incomplete Fabled Lands settings for book ' + bookId);
    fights.push(...rows.map(({support, ...row}) => row));
    Object.assign(seaChecks, support.seaChecks);
    Object.assign(rules, support.rules);
  });
  return { fights, seaChecks, rules, loadRoster };
}

export const createWarTornRoster = createFabledRoster;

export const {
  fights: WAR_TORN_FIGHTS,
  seaChecks: FABLED_SEA_CHECKS,
  rules: WAR_TORN_RULES,
  loadRoster,
} = createWarTornRoster(674);
