import { _effectiveCoversKindMode, _sortCoverItems, _visibleCoverItems } from './filters.js';
import { _startLazy, _refreshCoversDisplay, _trimCoversToFit } from './grid.js';
import { coverBrowseDefaults, coversState } from './state.js';
import { getToken, getUsername } from '../core/state.js';
import { bookRatingTags } from '../content/book-labels.js';
import { coverLanguageFlag, availableCoverLanguages, coverLanguageCodes, matchesCoverSearch, parseCoverSearch } from './search-filters.js';
import { t } from '../i18n.js';
import { fetchPublic } from '../core/util.js';
import { closePublicModal } from '../account/public-profile.js';
import { dismissTooltip } from '../ui-helpers/tooltip.js';

export function _initCoverSearch() {
  // Covers search
  const coversPanel2    = document.getElementById('covers-panel');
  const coversHeader    = document.getElementById('covers-header');
  const coversSearchEl  = document.getElementById('covers-search');
  const coversClearBtn  = document.getElementById('covers-search-clear');
  const coversSearchIcon = document.getElementById('covers-search-icon');
  const languageToggle = document.getElementById('covers-language-toggle');
  const languageOptions = document.getElementById('covers-language-options');
  const ratingToggle = document.getElementById('covers-rating-toggle');
  const ratingOptions = document.getElementById('covers-rating-options');
  const ratingChoices = [...bookRatingTags, 'nsfw'];
  const facets = [
    { toggle: languageToggle, options: languageOptions, selector: '[data-cover-language]', attribute: 'coverLanguage', field: '_coverLanguages', choices: coverLanguageCodes, allValue: null },
    { toggle: ratingToggle, options: ratingOptions, selector: '[data-cover-rating]', attribute: 'coverRating', field: '_coverRatings', choices: ratingChoices, allValue: null },
  ];
  const languageFacet = facets[0];
  const allLanguagesButton = languageOptions.querySelector('[data-cover-language="all"]');
  let publicLanguages;
  function syncLanguageOptions() {
    const available = availableCoverLanguages(coversState._allBooks);
    if (!publicLanguages || publicLanguages.size !== available.size ||
        [...available].some(code => !publicLanguages.has(code))) {
      publicLanguages = available;
      const locale = document.documentElement.lang || 'en';
      const languageNames = new Intl.DisplayNames(locale, { type: 'language' });
      const collator = new Intl.Collator(locale);
      const choices = [...available]
        .map(code => ({ code, name: languageNames.of(code) }))
        .sort((a, b) => collator.compare(a.name, b.name));
      const buttons = choices.map(({ code, name }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'covers-filter-chip covers-language-flag';
        button.dataset.coverLanguage = code;
        button.dataset.tooltip = name;
        button.dataset.tooltipFocus = '';
        button.setAttribute('aria-label', name);
        const flag = document.createElement('img');
        flag.src = `https://flagcdn.com/w20/${coverLanguageFlag(code)}.png`;
        flag.alt = code.toUpperCase();
        flag.loading = 'lazy';
        button.append(flag);
        return button;
      });
      languageOptions.replaceChildren(allLanguagesButton, ...buttons);
    }
    syncFacetButtons(languageFacet);
  }
  window.addEventListener('covers-catalog-updated', syncLanguageOptions);
  for (const choice of ratingChoices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'covers-rating-tag';
    button.dataset.coverRating = choice;
    button.dataset.tooltipFocus = '';
    button.dataset.tooltipWrap = 'true';
    if (choice === 'nsfw') {
      button.classList.add('pub-nsfw-tag');
      button.dataset.i18n = 'feed.nsfw';
      button.dataset.i18nTooltip = 'feed.nsfw_tooltip';
      button.textContent = t('feed.nsfw');
    } else {
      button.classList.add('book-age-tag');
      button.dataset.age = choice === 'nr' ? choice : choice.slice(0, -1);
      button.dataset.i18nTooltip = `books.age_guidance.${button.dataset.age}`;
      button.textContent = choice === 'nr' ? 'NR' : choice;
    }
    button.dataset.tooltip = t(button.dataset.i18nTooltip);
    ratingOptions.append(button);
  }

  function syncFacetButtons(facet) {
    const active = coversState[facet.field] ?? [];
    for (const button of facet.options.querySelectorAll(facet.selector)) {
      const choice = button.dataset[facet.attribute];
      button.setAttribute('aria-pressed', String(choice === 'all' ? !active.length : active.includes(choice)));
    }
  }

  function openFacet(active) {
    for (const facet of facets) {
      const open = facet === active;
      facet.options.hidden = !open;
      facet.toggle.setAttribute('aria-expanded', String(open));
    }
  }

  for (const facet of facets) {
    facet.toggle.addEventListener('click', () => {
      openFacet(facet.options.hidden ? facet : null);
      if (coversState._coversSortMode === 'random' && !coversPanel2.classList.contains('covers-searching')) _trimCoversToFit();
    });
    facet.options.addEventListener('click', e => {
      const choice = e.target.closest(facet.selector)?.dataset[facet.attribute];
      if (!choice) return;
      const active = coversState[facet.field] ?? [];
      const selected = new Set(facet === languageFacet && publicLanguages
        ? active.filter(code => publicLanguages.has(code))
        : active);
      if (choice === 'all') selected.clear();
      else if (!selected.delete(choice)) selected.add(choice);
      const availableCount = facet === languageFacet ? publicLanguages?.size : facet.choices.length;
      coversState[facet.field] = !selected.size || selected.size === availableCount ? facet.allValue : [...selected];
      syncFacetButtons(facet);
      saveBrowsePreferences(facet.field);
      refreshBrowseResults();
    });
  }
  document.getElementById('covers-search-form').addEventListener('submit', e => e.preventDefault());

  let authorSearch = null;
  let authorRequest = 0;
  function showAuthorResults() {
    const results = _visibleCoverItems({ authorBookIds: authorSearch.bookIds, includeNonReadableOnMobile: true });
    _startLazy(_sortCoverItems(results), t('covers.author_no_matches'));
  }
  async function fetchAuthorBookIds(name, bookId) {
    const params = new URLSearchParams({ name });
    if (bookId) params.set('bookId', bookId);
    const response = await fetchPublic(`/api/public/author-books?${params}`);
    if (!response.ok) throw new Error('Author search failed');
    const { bookIds } = await response.json();
    return new Set(bookIds.map(Number));
  }
  document.addEventListener('click', async e => {
    const author = e.target.closest('[data-author-filter]');
    if (!author) return;
    const name = author.dataset.authorFilter, bookId = author.dataset.authorBookId;
    const request = ++authorRequest;
    let bookIds;
    try { bookIds = await fetchAuthorBookIds(name, bookId); }
    catch { return; }
    if (request !== authorRequest) return;
    authorSearch = { name, bookId, bookIds };
    coversSearchEl.value = name;
    coversHeader.classList.add('covers-search-open');
    coversClearBtn.style.display = 'block';
    coversPanel2.classList.add('covers-searching');
    if (coversState._coversKindMode === 'series') {
      coversState._coversKindMode = 'all';
      _syncCoversKindUi();
      saveBrowsePreferences('_coversKindMode');
    }
    dismissTooltip();
    if (author.closest('#public-modal')) closePublicModal();
    if (document.body.classList.contains('covers-collapsed')) document.getElementById('covers-toggle')?.click();
    if (window.innerWidth <= 768 && !document.body.classList.contains('mobile-addbook-open')) {
      document.getElementById('mobile-addbook-btn')?.click();
    }
    showAuthorResults();
  });
  window.addEventListener('covers-catalog-updated', async () => {
    if (!authorSearch) return;
    const current = authorSearch;
    try {
      const bookIds = await fetchAuthorBookIds(current.name, current.bookId);
      if (authorSearch !== current) return;
      current.bookIds = bookIds;
      showAuthorResults();
    } catch {}
  });

  function _resetCoversSearch({ close = false, refresh = false } = {}) {
    authorSearch = null;
    authorRequest++;
    const wasSearching = coversPanel2.classList.contains('covers-searching');
    coversSearchEl.value = '';
    if (close) coversHeader.classList.remove('covers-search-open');
    coversClearBtn.style.display = coversHeader.classList.contains('covers-search-open') ? 'block' : 'none';
    coversPanel2.classList.remove('covers-searching');
    if (wasSearching || refresh) _refreshCoversDisplay();
  }

  coversSearchIcon.addEventListener('click', () => {
    coversHeader.classList.add('covers-search-open');
    coversClearBtn.style.display = 'block';
    coversSearchEl.focus({ preventScroll: true });
  });

  coversSearchEl.addEventListener('input', e => {
    if (authorSearch && e.target.value === authorSearch.name) { showAuthorResults(); return; }
    if (e.isTrusted) authorRequest++;
    authorSearch = null;
    const search = parseCoverSearch(e.target.value);
    if (!search.query) { _resetCoversSearch(); return; }
    coversClearBtn.style.display = 'block';
    coversPanel2.classList.add('covers-searching');
    const nsfw = search.nsfw || coversState._coverRatings?.includes('nsfw');
    const results = _visibleCoverItems({
      includeNonReadableOnMobile: search.nsfw || search.ages.has('nr'),
      searchLanguages: search.languages,
      explicitNsfwSearch: search.nsfw,
    }).filter(book => matchesCoverSearch(book, search));
    _startLazy(_sortCoverItems(results), nsfw ? t('covers.nsfw_no_matches') : '');
  });

  coversSearchEl.addEventListener('keydown', e => {
    if (e.key === 'Escape') _resetCoversSearch({ close: true });
  });

  coversClearBtn.addEventListener('click', () => {
    _resetCoversSearch({ close: true });
  });

  // Sort and kind dropdowns
  const coversSortEl    = document.getElementById('covers-sort');
  const coversSortLbl   = document.getElementById('covers-sort-label');
  const coversSortMenu  = document.getElementById('covers-sort-menu');
  const coversKindEl    = document.getElementById('covers-kind');
  const coversKindLbl   = document.getElementById('covers-kind-label');
  const coversKindMenu  = document.getElementById('covers-kind-menu');
  const _sortLabels = { alpha: 'A–Z', za: 'Z–A', latest: 'Latest', oldest: 'Oldest', random: 'Random', popular: 'Popular', longest: 'Longest', shortest: 'Shortest' };
  const _kindLabels = { all: 'All', books: 'Books', anthologies: 'Anthologies', series: 'Series', favorites: 'Favorites' };
  const chips = {
    'covers-filter-battlesim': '_coversBattleSimOnly',
    'covers-filter-livereading': '_coversLiveReadingOnly',
    'covers-filter-openworld': '_coversOpenWorldOnly',
    'covers-filter-notmine': '_coversNotMineOnly',
  };
  const accountStorageKey = () => getToken() && getUsername() ? `cover-browse:${getUsername()}` : null;

  let hasSavedBrowsePrefs = false;
  function saveBrowsePreferences(field) {
    const key = accountStorageKey();
    if (!key) return;
    const values = Object.fromEntries(Object.keys(coverBrowseDefaults).map(field => [field, coversState[field]]));
    values.ratingFilterVersion = 2;
    try { localStorage.setItem(key, JSON.stringify(values)); } catch {}
    // Carry device-local choices across on the first edit for an older account.
    const coverBrowse = hasSavedBrowsePrefs ? { [field]: values[field] } : values;
    coversState._hooks.savePrefs?.({ coverBrowse });
    hasSavedBrowsePrefs = true;
  }

  function _syncCoversKindUi() {
    const effective = _effectiveCoversKindMode();
    coversKindLbl.textContent = _kindLabels[effective] || effective;
    coversKindMenu.querySelectorAll('li').forEach(li => li.classList.toggle('active', li.dataset.value === effective));
    const favLi = coversKindMenu.querySelector('li[data-value="favorites"]');
    if (favLi) favLi.style.display = (getToken()) ? '' : 'none';
  }

  function _closeCoversMenus() {
    coversSortEl.classList.remove('open');
    coversKindEl.classList.remove('open');
  }

  function _syncCoversSortUi() {
    const val = coversState._coversSortMode;
    coversSortLbl.textContent = _sortLabels[val] || val;
    coversSortMenu.querySelectorAll('li').forEach(li => li.classList.toggle('active', li.dataset.value === val));
  }

  function refreshBrowseResults() {
    if (!coversPanel2.classList.contains('covers-searching')) {
      _refreshCoversDisplay();
    } else if (coversSearchEl.value.trim()) {
      coversSearchEl.dispatchEvent(new Event('input'));
    }
  }

  let browseAccount;
  function applyBrowseValues(values) {
    Object.assign(coversState, coverBrowseDefaults);
    if (Object.hasOwn(_sortLabels, values._coversSortMode)) coversState._coversSortMode = values._coversSortMode;
    if (Object.hasOwn(_kindLabels, values._coversKindMode)) coversState._coversKindMode = values._coversKindMode;
    for (const facet of facets) {
      const savedChoices = values[facet.field];
      if (savedChoices === null && facet.allValue === null) {
        coversState[facet.field] = null;
      } else if (Array.isArray(savedChoices)) {
        const codes = facet === languageFacet ? savedChoices.map(code => code === 'pt-br' ? 'pt' : code) : savedChoices;
        const selected = facet.choices.filter(choice => codes.includes(choice));
        if (facet.field === '_coverRatings' && !values.ratingFilterVersion &&
            bookRatingTags.every(choice => choice === 'nr' || selected.includes(choice)) && !selected.includes('nr')) {
          selected.push('nr');
        }
        // Older Ratings preferences used an empty array for the initial selection.
        if (selected.length) coversState[facet.field] = selected.length === facet.choices.length ? facet.allValue : selected;
      }
    }
    for (const field of Object.values(chips)) coversState[field] = values[field] === true;
  }

  function syncBrowseControls() {
    _syncCoversSortUi();
    _syncCoversKindUi();
    for (const facet of facets) syncFacetButtons(facet);
    for (const [id, field] of Object.entries(chips)) {
      document.getElementById(id)?.setAttribute('aria-pressed', String(coversState[field]));
    }
  }

  function restoreBrowsePreferences({ initial = false } = {}) {
    const key = accountStorageKey();
    if (!initial && key === browseAccount) return;
    browseAccount = key;
    hasSavedBrowsePrefs = false;
    let values = {};
    if (key) {
      try {
        const saved = JSON.parse(localStorage.getItem(key) || 'null');
        values = saved ?? (initial ? {
          _coversSortMode: localStorage.getItem('covers-sort'),
          _coversKindMode: localStorage.getItem('covers-kind'),
          _coversBattleSimOnly: localStorage.getItem('covers-battlesim-only') === '1',
          _coversLiveReadingOnly: localStorage.getItem('covers-livereading-only') === '1',
          _coversOpenWorldOnly: localStorage.getItem('covers-openworld-only') === '1',
          _coversNotMineOnly: localStorage.getItem('covers-notmine-only') === '1',
        } : {});
      } catch {}
    }
    applyBrowseValues(values);
    syncBrowseControls();
    openFacet(null);
    if (publicLanguages || coversState._allBooks.length) syncLanguageOptions();
    const notMine = document.getElementById('covers-filter-notmine');
    if (notMine) notMine.style.display = getToken() ? '' : 'none';
    _closeCoversMenus();
    _resetCoversSearch({ close: true, refresh: true });
  }

  restoreBrowsePreferences({ initial: true });
  for (const legacy of ['covers-sort', 'covers-kind', 'covers-battlesim-only',
    'covers-livereading-only', 'covers-openworld-only', 'covers-notmine-only']) {
    localStorage.removeItem(legacy);
  }
  window.addEventListener('username-change', () => restoreBrowsePreferences());
  window.addEventListener('cover-browse-prefs', event => {
    const key = accountStorageKey(), values = event.detail;
    if (!key || !values || typeof values !== 'object' || Array.isArray(values)) return;
    if (key !== browseAccount) restoreBrowsePreferences();
    hasSavedBrowsePrefs = true;
    const fields = Object.keys(coverBrowseDefaults);
    const before = JSON.stringify(fields.map(field => coversState[field]));
    applyBrowseValues(values);
    try { localStorage.setItem(key, JSON.stringify(values)); } catch {}
    if (before === JSON.stringify(fields.map(field => coversState[field]))) return;
    syncBrowseControls();
    refreshBrowseResults();
  });
  window.addEventListener('auth-token-change', () => {
    if (!getToken()) restoreBrowsePreferences();
  });
  window.addEventListener('storage', event => {
    if (event.key === null || event.key === 'gamebook_auth_token' || event.key === 'gamebook_username') restoreBrowsePreferences();
  });

  coversSortEl.addEventListener('click', e => {
    e.stopPropagation();
    coversKindEl.classList.remove('open');
    coversSortEl.classList.toggle('open');
  });
  coversSortEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      coversKindEl.classList.remove('open');
      coversSortEl.classList.toggle('open');
    }
    if (e.key === 'Escape') coversSortEl.classList.remove('open');
  });
  coversSortMenu.addEventListener('click', e => {
    const li = e.target.closest('li[data-value]');
    if (!li) return;
    e.stopPropagation();
    _closeCoversMenus();
    coversSortEl.blur();
    coversState._coversSortMode = li.dataset.value;
    _syncCoversSortUi();
    saveBrowsePreferences('_coversSortMode');
    refreshBrowseResults();
  });
  coversKindEl.addEventListener('click', e => {
    e.stopPropagation();
    coversSortEl.classList.remove('open');
    coversKindEl.classList.toggle('open');
  });
  coversKindEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      coversSortEl.classList.remove('open');
      coversKindEl.classList.toggle('open');
    }
    if (e.key === 'Escape') coversKindEl.classList.remove('open');
  });
  coversKindMenu.addEventListener('click', e => {
    const li = e.target.closest('li[data-value]');
    if (!li) return;
    e.stopPropagation();
    _closeCoversMenus();
    coversKindEl.blur();
    coversState._coversKindMode = li.dataset.value;
    _syncCoversKindUi();
    saveBrowsePreferences('_coversKindMode');
    refreshBrowseResults();
  });
  document.addEventListener('click', _closeCoversMenus);

  for (const [id, field] of Object.entries(chips)) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener('click', () => {
      coversState[field] = !coversState[field];
      el.setAttribute('aria-pressed', String(coversState[field]));
      saveBrowsePreferences(field);
      refreshBrowseResults();
    });
  }
}
