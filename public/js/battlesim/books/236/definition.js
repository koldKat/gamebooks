import { createRosterLoader } from '../../roster-data.js';

// Book identity and declarative defaults; no DOM or saved-state access.
export const definition = Object.freeze({
  "id": 236,
  "title": "Dead of Night",
  "family": "fighting-fantasy",
  "stateKey": "sim236",
  "i18nPrefix": "battlesim236"
});

export function createDeadOfNightRoster(bookId) {
  const servantRules = [];
  const myurrRules = {};
  let enemies;
  const loadServantRules = createRosterLoader(bookId, 'SERVANT_NAME_RULES', entries => {
    // Older English catalog rows escaped the regular expression twice.
    const patterns = entries.map(entry => new RegExp(entry.namePattern.replaceAll('\\\\b', '\\b'), entry.flags));
    servantRules.splice(0, servantRules.length, ...patterns);
  });
  const loadMyurrRules = createRosterLoader(bookId, 'MYURR_RULES', entries => {
    if (entries.length !== 1 || !Number.isSafeInteger(entries[0].extraAttacks) || entries[0].extraAttacks < 0) {
      throw new Error('Incomplete Myurr attack settings');
    }
    Object.assign(myurrRules, entries[0]);
  });

  async function loadRoster(fetcher) {
    let response;
    const fetchOnce = async path => {
      response ||= Promise.resolve(fetcher(path)).then(async result => ({ ok: result.ok, rows: result.ok ? await result.json() : [] }));
      const { ok, rows } = await response;
      if (ok) enemies = rows;
      return { ok, json: async () => rows };
    };
    await Promise.all([loadServantRules(fetchOnce), loadMyurrRules(fetchOnce)]);
  }

  return { servantRules, myurrRules, loadRoster, getEnemies: () => enemies };
}

export const rosterRules = createDeadOfNightRoster(definition.id);
export const { servantRules: SERVANT_NAME_RULES, myurrRules: MYURR_RULES, loadRoster } = rosterRules;
