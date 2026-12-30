// Keep the covers panel and both activity feeds on the same edition codes and flags.
export const coverLanguageCodes = Object.freeze(['ar', 'bg', 'cs', 'de', 'en', 'es', 'et', 'fi', 'fil', 'fr', 'ga', 'he', 'it', 'ja', 'ko', 'nl', 'pl', 'pt', 'ro', 'ru', 'sv', 'vi', 'zh']);
export function coverLanguageFlag(code) {
  return ({ ar: 'sa', cs: 'cz', en: 'gb', et: 'ee', fil: 'ph', ga: 'ie', he: 'il', ja: 'jp', ko: 'kr', sv: 'se', vi: 'vn', zh: 'cn' })[code] ?? code;
}

let languageNames;
export function bookLanguageFlag(code, locale = globalThis.document?.documentElement?.lang || 'en') {
  if (!coverLanguageCodes.includes(code)) return '';
  if (languageNames?.locale !== locale) {
    languageNames = { locale, display: new Intl.DisplayNames(locale, { type: 'language' }) };
  }
  const name = languageNames.display.of(code);
  const flag = coverLanguageFlag(code);
  return `&nbsp;<span class="book-language-flag" data-tooltip="${name}" data-tooltip-focus data-tooltip-tap tabindex="0"><img src="https://flagcdn.com/w40/${flag}.png" alt="${name}" width="18" height="12" loading="lazy" referrerpolicy="no-referrer"></span>`;
}
