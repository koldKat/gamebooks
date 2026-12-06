import { createRosterLoader } from '../../roster-data.js';

export function createHouseOfHellRoster(bookId, onLoad) {
  let roster;
  const loadRoster = createRosterLoader(bookId, 'KRIS_KNIFE_RULES', entries => {
    const rules = entries.find(entry => entry.support)?.support.rules;
    if (!rules || !['fireSpriteLuckyDamage', 'fireSpriteUnluckyDamage', 'fireSpriteBaselineDamage', 'ghoulParalysisThreshold']
      .every(key => Number.isSafeInteger(rules[key]))) throw new Error('Incomplete House of Hell settings');
    roster = {
      KRIS_KNIFE_RULES: entries.map(({ support, ...entry }) => entry),
      FIRESPRITE_LUCKY_DMG: rules.fireSpriteLuckyDamage,
      FIRESPRITE_UNLUCKY_DMG: rules.fireSpriteUnluckyDamage,
      FIRESPRITE_BASELINE_DMG: rules.fireSpriteBaselineDamage,
      GHOUL_PARALYSIS_THRESHOLD: rules.ghoulParalysisThreshold,
    };
    onLoad?.(roster);
  });
  return { loadRoster, readRoster: () => roster };
}
