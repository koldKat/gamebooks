import { foldForSearch, matchesSearch } from '../core/sort.js';
import { ageRatingFromTag } from '../content/book-labels.js';
import { getBookAgeRating, hasNsfwLabel } from '../content/nsfw.js';

const languageCodes = new Set(['ar', 'bg', 'cs', 'de', 'en', 'es', 'et', 'fi', 'fil', 'fr', 'ga', 'he', 'it', 'ja', 'ko', 'nl', 'pl', 'pt', 'ro', 'ru', 'sv', 'vi', 'zh']);
export const coverLanguageCodes = [...languageCodes];
export function coverLanguageFlag(code) {
  return ({ ar: 'sa', cs: 'cz', en: 'gb', et: 'ee', fil: 'ph', ga: 'ie', he: 'il', ja: 'jp', ko: 'kr', sv: 'se', vi: 'vn', zh: 'cn' })[code] ?? code;
}
const ambiguousCodes = new Set(['ar', 'de', 'et', 'he', 'it']);
export function coverLanguage(book) {
  return languageCodes.has(book.language) ? book.language : 'und';
}

export function matchesCoverLanguages(book, languages) {
  if (!languages.size) return true;
  if (book.isSeries && book.coverCandidates?.length) {
    return book.coverCandidates.some(child => languages.has(coverLanguage(child)));
  }
  return languages.has(coverLanguage(book));
}

export function availableCoverLanguages(publicBooks) {
  const available = new Set(publicBooks
    .filter(book => !book.isSeries && book.coverUrl?.trim())
    .map(coverLanguage)
    .filter(code => languageCodes.has(code)));
  // Scheduled editions appear before their first public cover.
  for (const code of ['fi', 'ga', 'ja', 'ko']) available.add(code);
  return available;
}

export function matchesCoverRatings(book, ages, nsfw) {
  if (ages.size && (book.isSeries || book.isContainer || !ages.has(getBookAgeRating(book)))) return false;
  return !nsfw || hasNsfwLabel(book);
}

export function parseCoverSearch(value) {
  const query = foldForSearch(value.trim());
  const tokens = query.split(/\s+/);
  const ages = new Set(tokens.map(ageRatingFromTag).filter(age => age !== undefined));
  const languageTokens = new Map();
  for (const token of tokens) {
    const explicit = token.startsWith('lang:');
    const code = explicit ? token.slice(5) : token;
    if (!languageCodes.has(code)) continue;
    if (!explicit && ambiguousCodes.has(code) && tokens.length > 1 && !ages.size) continue;
    languageTokens.set(token, code);
  }
  const languages = new Set(languageTokens.values());
  const nsfw = tokens.includes('nsfw');
  const terms = nsfw || ages.size || languages.size
    ? tokens.filter(token => token !== 'nsfw' && !languageTokens.has(token) && ageRatingFromTag(token) === undefined)
    : [query];
  return { query, ages, languages, nsfw, terms };
}

export function matchesCoverSearch(book, { query, ages, languages, nsfw, terms }) {
  if (query === 'anthology' || query === 'anthologies') return !!book.isContainer;
  if (query === 'series') return !!book.isSeries;
  if (!matchesCoverLanguages(book, languages)) return false;
  if (!matchesCoverRatings(book, ages, nsfw)) return false;
  const fields = [book.name, ...(book.childNames || []), book.authors, book.seriesName];
  return terms.every(term => fields.some(value => matchesSearch(value, term)));
}
