import { _effectiveCoversKindMode, _sortCoverItems, _visibleCoverItems } from './filters.js';
import { _startLazy, _refreshCoversDisplay } from './grid.js';
import { coverBrowseDefaults, coversState } from './state.js';
import { getToken, getUsername } from '../core/state.js';
import { foldForSearch, matchesSearch } from '../core/sort.js';
import { hasNsfwLabel, hideNsfwBooks, isHiddenNsfwBook } from '../content/nsfw.js';
import { t } from '../i18n.js';

export function _initCoverSearch() {
  // Covers search
  const coversPanel2    = document.getElementById('covers-panel');
  const coversHeader    = document.getElementById('covers-header');
  const coversSearchEl  = document.getElementById('covers-search');
  const coversClearBtn  = document.getElementById('covers-search-clear');
  const coversSearchIcon = document.getElementById('covers-search-icon');
  let aliasTimer;
  let aliasRequest;
  document.getElementById('covers-search-form').addEventListener('submit', e => e.preventDefault());

  function cancelAliasLookup() {
    clearTimeout(aliasTimer);
    aliasRequest?.abort();
  }

  function _closeCoversSearch() {
    cancelAliasLookup();
    coversSearchEl.value = '';
    coversClearBtn.style.display = 'none';
    coversPanel2.classList.remove('covers-searching');
    coversHeader.classList.remove('covers-search-open');
    _refreshCoversDisplay();
  }

  function _clearCoversSearch() {
    cancelAliasLookup();
    coversSearchEl.value = '';
    coversClearBtn.style.display = coversHeader.classList.contains('covers-search-open') ? 'block' : 'none';
    coversPanel2.classList.remove('covers-searching');
    _refreshCoversDisplay();
  }

  coversSearchIcon.addEventListener('click', () => {
    coversHeader.classList.add('covers-search-open');
    coversClearBtn.style.display = 'block';
    coversSearchEl.focus();
  });

  coversSearchEl.addEventListener('input', e => {
    cancelAliasLookup();
    const q = foldForSearch(e.target.value.trim());
    if (!q) { _clearCoversSearch(); return; }
    coversClearBtn.style.display = 'block';
    const isAnthologySearch = q === 'anthology' || q === 'anthologies';
    const isSeriesSearch = q === 'series';
    const terms = q.split(/\s+/);
    const isNsfwSearch = terms.includes('nsfw');
    const searchTerms = isNsfwSearch ? terms.filter(term => term !== 'nsfw') : [q];
    coversPanel2.classList.add('covers-searching');
    if (isNsfwSearch && hideNsfwBooks()) {
      _startLazy([], t(getToken() ? 'covers.nsfw_hidden' : 'covers.nsfw_sign_in'));
      return;
    }
    const results = _visibleCoverItems({ includeNonReadableOnMobile: isNsfwSearch })
      .filter(b => {
        if (isAnthologySearch) return b.isContainer;
        if (isSeriesSearch) return b.isSeries;
        if (isNsfwSearch && !hasNsfwLabel(b)) return false;
        const fields = [b.name, ...(b.childNames || []), b.authors, b.seriesName];
        return searchTerms.every(term => fields.some(value => matchesSearch(value, term)));
      });
    _startLazy(_sortCoverItems(results), isNsfwSearch ? t('covers.nsfw_no_matches') : '');
    if (!isAnthologySearch && !isSeriesSearch && !isNsfwSearch && /^[a-z0-9]+$/.test(q)) {
      const controller = new AbortController();
      aliasRequest = controller;
      aliasTimer = setTimeout(async () => {
        try {
          const response = await fetch(`/api/public/cover-search-alias?q=${encodeURIComponent(q)}`, {
            signal: controller.signal,
          });
          if (!response.ok) return;
          const ids = await response.json();
          if (!Array.isArray(ids) || controller.signal.aborted) return;
          const allowed = new Set(ids);
          // A named collection is an explicit request to see those covers.
          const translations = coversState._allBooks.filter(book =>
            allowed.has(book.id) && book.coverUrl && !isHiddenNsfwBook(book));
          _startLazy(_sortCoverItems(translations));
        } catch (_) {
          // Ordinary title search still works if alias resolution is unavailable.
        }
      }, 200);
    }
  });

  coversSearchEl.addEventListener('keydown', e => {
    if (e.key === 'Escape') _closeCoversSearch();
  });

  coversClearBtn.addEventListener('click', () => {
    _closeCoversSearch();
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

  function saveBrowsePreferences() {
    const key = accountStorageKey();
    if (!key) return;
    const values = Object.fromEntries(Object.keys(coverBrowseDefaults).map(field => [field, coversState[field]]));
    try { localStorage.setItem(key, JSON.stringify(values)); } catch {}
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
  function restoreBrowsePreferences({ initial = false } = {}) {
    const key = accountStorageKey();
    if (!initial && key === browseAccount) return;
    browseAccount = key;
    Object.assign(coversState, coverBrowseDefaults);
    if (key) {
      try {
        const saved = JSON.parse(localStorage.getItem(key) || 'null');
        const values = saved ?? (initial ? {
          _coversSortMode: localStorage.getItem('covers-sort'),
          _coversKindMode: localStorage.getItem('covers-kind'),
          _coversBattleSimOnly: localStorage.getItem('covers-battlesim-only') === '1',
          _coversLiveReadingOnly: localStorage.getItem('covers-livereading-only') === '1',
          _coversOpenWorldOnly: localStorage.getItem('covers-openworld-only') === '1',
          _coversNotMineOnly: localStorage.getItem('covers-notmine-only') === '1',
        } : {});
        if (Object.hasOwn(_sortLabels, values._coversSortMode)) coversState._coversSortMode = values._coversSortMode;
        if (Object.hasOwn(_kindLabels, values._coversKindMode)) coversState._coversKindMode = values._coversKindMode;
        for (const field of Object.values(chips)) coversState[field] = values[field] === true;
        if (initial && !saved) saveBrowsePreferences();
      } catch {}
    }
    _syncCoversSortUi();
    _syncCoversKindUi();
    for (const [id, field] of Object.entries(chips)) {
      const chip = document.getElementById(id);
      if (chip) chip.setAttribute('aria-pressed', String(coversState[field]));
    }
    const notMine = document.getElementById('covers-filter-notmine');
    if (notMine) notMine.style.display = getToken() ? '' : 'none';
    _closeCoversMenus();
    _closeCoversSearch();
  }

  restoreBrowsePreferences({ initial: true });
  for (const legacy of ['covers-sort', 'covers-kind', 'covers-battlesim-only',
    'covers-livereading-only', 'covers-openworld-only', 'covers-notmine-only']) {
    localStorage.removeItem(legacy);
  }
  window.addEventListener('username-change', () => restoreBrowsePreferences());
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
    saveBrowsePreferences();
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
    saveBrowsePreferences();
    refreshBrowseResults();
  });
  document.addEventListener('click', _closeCoversMenus);

  for (const [id, field] of Object.entries(chips)) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener('click', () => {
      coversState[field] = !coversState[field];
      el.setAttribute('aria-pressed', String(coversState[field]));
      saveBrowsePreferences();
      refreshBrowseResults();
    });
  }
}
