import { createRosterLoader } from '../../roster-data.js';
import { loadRoster as loadCrownRoster } from '../../engines/legendary-kingdoms/crown.js';
import { CROWN_PROFILES } from '../../engines/legendary-kingdoms/character.js';

export const definition = Object.freeze({
  id: 4316,
  title: 'Короната и кулата',
  family: 'legendary-kingdoms',
  stateKey: 'sim4316',
  i18nPrefix: 'battlesim4316',
});

const characterKeys = new Map([
  ...Object.entries(CROWN_PROFILES).map(([id, profile]) => [profile.name, 'profile.' + id]),
  ['Prince Robyn', 'companion.robyn'],
  ['Sar Wilmot', 'companion.wilmot'],
]);
const labels = new Map();
const loadDisplayNames = createRosterLoader(definition.id, 'DISPLAY_NAMES', entries => {
  const names = new Map();
  for (const {canonicalName, name} of entries) {
    if (typeof canonicalName !== 'string' || !canonicalName || typeof name !== 'string' || !name ||
        (names.has(canonicalName) && names.get(canonicalName) !== name)) {
      throw new TypeError('Invalid Crown & Tower display names');
    }
    names.set(canonicalName, name);
  }
  for (const [canonicalName, name] of names) labels.set(canonicalName, name);
});

export async function loadRoster(fetcher) {
  await Promise.all([loadCrownRoster(fetcher), loadDisplayNames(fetcher)]);
}

export function displayName(name, translate) {
  const key = characterKeys.get(name);
  return key ? translate(definition.i18nPrefix + '.' + key) : labels.get(name) ?? name;
}
