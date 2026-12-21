import { coverLanguageCodes } from '../covers/search-filters.js';
import { t } from '../i18n.js';

export function setupEditionLanguageSelect(id, value = null) {
  const select = document.getElementById(id);
  const locale = document.documentElement.lang || 'en';
  const displayNames = new Intl.DisplayNames(locale, { type: 'language' });
  const collator = new Intl.Collator(locale);
  const choices = coverLanguageCodes.map(code => [code, displayNames.of(code === 'zh' ? 'cmn' : code)]);
  choices.sort((a, b) => collator.compare(a[1], b[1]));
  select.replaceChildren(new Option(t('books.language_unspecified'), ''),
    ...choices.map(([code, name]) => new Option(name, code)));
  select.value = coverLanguageCodes.includes(value) ? value : '';
}
