import {loadRosterDataset} from '../../roster-data.js';
import {normalizeD20Actor} from './core.js';

export function createD20Catalog(definition) {
  let installed;
  let pending;

  async function install(fetcher) {
    const response = await fetcher(`/api/books/${definition.id}/enemies`);
    if (!response.ok) throw new Error('Could not load the encounter roster');
    const rows = await response.json();
    const fetchRows = async () => ({ok:true, json:() => rows});
    const [profiles, presets, [rules]] = await Promise.all(
      ['OPPONENTS', 'ENCOUNTERS', 'RULES'].map(dataset => loadRosterDataset(definition.id, dataset, fetchRows))
    );
    const fighters = new Map(profiles.map(profile => [profile.key, normalizeD20Actor(profile)]));
    if (!rules || !presets.length || fighters.size !== profiles.length) throw new RangeError('Incomplete encounter roster');

    function fighter(key) {
      const actor = fighters.get(key);
      if (!actor) throw new RangeError('Unknown combatant');
      return actor;
    }

    const companions = rules.companionKeys.map(fighter);
    function expandGroups(groups) {
      if (!groups.length) throw new RangeError('Empty combat encounter');
      return groups.map(({opponentKey, count, attackPlan, arrivalRound, ac, hp}) => {
        const actor = fighter(opponentKey);
        const profile = {...actor, count, ...(attackPlan ? {features:{...actor.features, attackPlan}} : {})};
        if (arrivalRound != null) profile.arrivalRound = arrivalRound;
        if (ac != null) profile.ac = ac;
        if (hp != null) profile.hp = profile.maxHp = profile.baseMaxHp = hp;
        return normalizeD20Actor(profile);
      });
    }
    const encounters = presets.map(preset => {
      const partyProfiles = Object.fromEntries(Object.entries(preset.partyGroups ?? {}).map(([size, groups]) => [
        size, expandGroups(groups),
      ]));
      const arrivals = preset.options?.conditionalArrivals;
      return {
        ...preset,
        ...(arrivals && {options:{...preset.options,conditionalArrivals:{
          ...arrivals,profile:expandGroups([arrivals.group])[0],
        }}}),
        profiles:expandGroups(preset.groups),
        partyProfiles,
        companions:(preset.companionKeys ?? []).map(fighter),
        contextRules:rules,
      };
    });
    const opponents = [...fighters.values()].filter(actor => !rules.companionKeys.includes(actor.key));
    installed = {opponents, companions, encounters, rules};
    return installed;
  }

  return {
    load(fetcher) {
      if (installed) return Promise.resolve(installed);
      if (!pending) pending = install(fetcher).finally(() => { pending = null; });
      return pending;
    },
  };
}
