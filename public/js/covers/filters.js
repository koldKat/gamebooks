import { _sortedByName, _isMobile, _shuffle } from './helpers.js';
import { coversState } from './state.js';
import { getToken } from '../core/state.js';
import { getBookAgeRating, hasNsfwLabel, isHiddenNsfwBook } from '../content/nsfw.js';
import { ageRatingFromTag, bookAgeRatingTags } from '../content/book-labels.js';
import { coverLanguage, coverLanguageCodes, matchesCoverLanguages } from './search-filters.js';

// ── Favorites management ───────────────────────────────────────────────────────
export function _setCoverFavoritesFromPrefs(p = {}) {
  coversState._favoriteBookIds = new Set((Array.isArray(p.favoriteBookIds) ? p.favoriteBookIds : [])
    .map(Number)
    .filter(Number.isInteger));
  coversState._favoriteSeriesIds = new Set((Array.isArray(p.favoriteSeriesIds) ? p.favoriteSeriesIds : [])
    .map(Number)
    .filter(Number.isInteger));
}

export function _isFavoriteCoverItem(item) {
  return item.isSeries
    ? coversState._favoriteSeriesIds.has(Number(item.entityId))
    : coversState._favoriteBookIds.has(Number(item.id));
}

// ── Cover item queries ─────────────────────────────────────────────────────────
export function _isLazyMode() { return true; }

export function _effectiveCoversKindMode() {
  if (!getToken()) return coversState._coversKindMode === 'favorites' ? 'all' : coversState._coversKindMode;
  return coversState._coversKindMode;
}

export function selectedCoverLanguages() {
  const preference = getToken()
    ? coversState._coverDisplayLanguages ?? coversState._accountCoverLanguageDefaults
    : coversState._guestCoverDisplayLanguages;
  return preference ?? coversState._detectedCoverLanguages;
}

export function coverMatchesLanguagePreference(book, selected) {
  const language = coverLanguage(book);
  return selected.has(language) || (language === 'und' && coverLanguageCodes.every(code => selected.has(code)));
}

export function syncCoverLanguageSettings() {
  const selected = selectedCoverLanguages();
  const flags = document.getElementById('cover-language-settings-flags');
  if (!flags) return;
  const options = Array.from(flags.querySelectorAll('input[name="cover-display-language"]'));
  for (const input of options) input.checked = selected.includes(input.value);
  const all = flags.querySelector('#cover-display-all-languages');
  if (all) all.checked = options.every(input => input.checked);
}

export function _coverTooltipTitlePercent() {
  return coversState._coverTooltipTitlePct;
}

// An anthology matches simulator filters if any child has a simulator.
export function _hasBattleSim(item) {
  if (item.isSeries) return false;
  return !!item.hasBattleSim;
}

// Anthology and series covers carry aggregated reader availability.
export function _hasLiveReading(item) {
  return !!item.hasLiveReading;
}

// Format badges include an anthology's public children; paths stay on their own books.
export function _hasPdf(item) {
  return !item.isSeries && !!(item.pdfPath || item.hasPdf);
}


// Stack PDF badges after battle-sim and reading badges.
export function _bottomLeftBadgeCount(item) {
  return (_hasBattleSim(item) ? 1 : 0) + (_hasLiveReading(item) ? 1 : 0);
}


// Take one ownership snapshot for each catalog pass.
export function _getOwnedCoverBookIds() {
  const books = coversState._hooks.getCachedBooks?.();
  return new Set(Array.isArray(books) ? books.map(book => book.id) : []);
}

export function _isNotInMyBooks(item, ownedIds) {
  // A series is not-owned only when none of its books are owned.
  if (item.isSeries) return !(item.bookIds || []).some(id => ownedIds.has(id));
  return !ownedIds.has(item.id);
}

export function _visibleCoverItems({ includeNonReadableOnMobile = false, searchLanguages, explicitNsfwSearch = false, authorBookIds } = {}) {
  const languages = searchLanguages?.size ? searchLanguages : new Set(coversState._coverLanguages);
  const preferredLanguages = new Set(selectedCoverLanguages());
  const matchesLanguage = book => languages.size
    ? matchesCoverLanguages(book, languages)
    : coverMatchesLanguagePreference(book, preferredLanguages);
  const ratings = coversState._coverRatings ?? [];
  const ages = new Set(ratings.map(ageRatingFromTag).filter(age => age !== undefined));
  const allAgeBands = bookAgeRatingTags.every(tag => ages.has(ageRatingFromTag(tag)));
  const noRatingSelected = ages.has('nr');
  const nsfw = ratings.includes('nsfw');
  const includeNsfw = !ratings.length || nsfw || explicitNsfwSearch;
  const series = includeNsfw ? coversState._unfilteredSeriesCovers ?? coversState._allSeriesCovers : coversState._allSeriesCovers;
  function matchesRating(item) {
    if (!ratings.length) return true;
    const age = getBookAgeRating(item);
    const ageMatches = ages.has(age) || (age == null && allAgeBands);
    if (hasNsfwLabel(item)) return nsfw || (explicitNsfwSearch && ageMatches);
    return ageMatches;
  }
  const base = [...coversState._allBooks, ...series].filter(item =>
    (!authorBookIds || (!item.isSeries && (authorBookIds.has(item.id) || item.childIds?.some(id => authorBookIds.has(id))))) &&
    !isHiddenNsfwBook(item, includeNsfw) &&
    (item.isSeries || !!item.coverUrl?.trim()) &&
    (item.isSeries || matchesLanguage(item)) &&
    matchesRating(item)).flatMap(item => {
    if (!item.isSeries) return [item];
    const candidates = item.coverCandidates ?? [];
    const coverCandidates = candidates.filter(matchesLanguage);
    const coverSources = coverCandidates.slice(0, 4).map(book => book.coverUrl);
    if (!coverSources.length && (candidates.length || !matchesLanguage(item))) return [];
    return [{ ...item, coverSources, coverCandidates }];
  });
  const mode = _effectiveCoversKindMode();
  let items;
  if (mode === 'books') items = base.filter(b => !b.isSeries && !b.isContainer);
  else if (mode === 'anthologies') items = base.filter(b => !!b.isContainer);
  else if (mode === 'series') items = base.filter(b => !!b.isSeries);
  else if (mode === 'favorites') items = base.filter(_isFavoriteCoverItem);
  else items = base;
  // Exclude series covers from battle-sim filters; they do not represent one simulator.
  if (coversState._coversBattleSimOnly) items = items.filter(_hasBattleSim);
  const mobileLibrary = _isMobile() && Boolean(getToken());
  if (coversState._coversLiveReadingOnly || mobileLibrary) {
    items = items.filter(item => !item.isSeries);
  }
  const showNonReadable = includeNonReadableOnMobile || nsfw || (noRatingSelected && !allAgeBands);
  if (coversState._coversLiveReadingOnly || (mobileLibrary && !showNonReadable)) {
    items = items.filter(_hasLiveReading);
  }
  // Open world is a series-only concept - non-series items never match.
  if (coversState._coversOpenWorldOnly) items = items.filter(i => !!i.isOpenWorld);
  if (coversState._coversNotMineOnly && getToken()) {
    const ownedIds = _getOwnedCoverBookIds();
    items = items.filter(item => _isNotInMyBooks(item, ownedIds));
  }
  return items;
}

export function _sortCoverItems(items) {
  if (coversState._coversSortMode === 'alpha')    return _sortedByName(items);
  if (coversState._coversSortMode === 'za')       return _sortedByName(items).reverse();
  if (coversState._coversSortMode === 'random')   return _shuffle(items);
  if (coversState._coversSortMode === 'latest')   return [...items].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  if (coversState._coversSortMode === 'oldest')   return [...items].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  if (coversState._coversSortMode === 'popular')  return [...items].sort((a, b) => (b.libraryCount || 0) - (a.libraryCount || 0));
  if (coversState._coversSortMode === 'longest')  return [...items].filter(i => i.totalSections > 0).sort((a, b) => b.totalSections - a.totalSections);
  if (coversState._coversSortMode === 'shortest') return [...items].filter(i => i.totalSections > 0).sort((a, b) => a.totalSections - b.totalSections);
  return [...items];
}

export function _sortedAllBooks() {
  return _sortCoverItems(_visibleCoverItems());
}

export function _randomizedCoverItems() {
  return _shuffle(_visibleCoverItems());
}
