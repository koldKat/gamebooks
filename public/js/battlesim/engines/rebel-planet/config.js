import { loadRosterDataset } from '../../roster-data.js';

export function createRebelPlanetConfig(bookId) {
  const REBEL_RULES = {};
  const encounters = [];
  let pending;
  function loadRoster(fetcher) {
    pending ??= (async () => {
      const response = await fetcher(`/api/books/${bookId}/enemies`);
      if (!response.ok) throw new Error('Could not load Rebel Planet opponents');
      const rows = await response.json();
      const cachedResponse = () => ({ ok: true, json: () => rows });
      const [rules] = await loadRosterDataset(bookId, 'REBEL_RULES', cachedResponse);
      const requiredRules = ['escalatingBaseDamage', 'escalatingPerHit', 'tailHitMin', 'tailDamage'];
      if (!requiredRules.every(key => Number.isSafeInteger(rules[key]) && rules[key] >= 0)) {
        throw new Error('Incomplete Rebel Planet settings');
      }
      if (rows.some(row => row.stats?.dataset === 'REBEL_ENCOUNTERS')) {
        const presets = await loadRosterDataset(bookId, 'REBEL_ENCOUNTERS', cachedResponse);
        const sections = new Set();
        for (const { section, name, rules: encounterRules, opponents } of presets) {
          if (!Number.isSafeInteger(section) || section < 1 || sections.has(section) ||
              typeof name !== 'string' || !name.trim() || !encounterRules ||
              !['single', 'sequential', 'simultaneous'].includes(encounterRules.order) ||
              !Array.isArray(opponents) || opponents.length < 1 ||
              opponents.some(opponent => typeof opponent.name !== 'string' || !opponent.name.trim() ||
                !Number.isSafeInteger(opponent.skill) || opponent.skill < 0 ||
                !Number.isSafeInteger(opponent.stamina) || opponent.stamina < 1) ||
              (encounterRules.tail && (!Number.isSafeInteger(encounterRules.tail.every) ||
                encounterRules.tail.every < 1 || !opponents[encounterRules.tail.opponent]))) {
            throw new Error('Incomplete Rebel Planet encounter');
          }
          sections.add(section);
        }
        encounters.push(...presets);
      }
      Object.assign(REBEL_RULES, rules);
    })().catch(error => {
      pending = undefined;
      throw error;
    });
    return pending;
  }
  return { REBEL_RULES, encounters, loadRoster };
}
