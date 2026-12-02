import { _effectiveCoversKindMode, _sortCoverItems, _visibleCoverItems } from './filters.js';
import { _startLazy, _refreshCoversDisplay } from './grid.js';
import { coversState } from './state.js';
import { getToken } from '../core/state.js';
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

  function _applyCoversSortMode(val) {
    coversState._coversSortMode = val;
    coversSortLbl.textContent = _sortLabels[val] || val;
    coversSortMenu.querySelectorAll('li').forEach(li => li.classList.toggle('active', li.dataset.value === val));
    localStorage.setItem('covers-sort', val);
    _refreshCoversDisplay();
  }

  function _applyCoversKindMode(val) {
    coversState._coversKindMode = val;
    localStorage.setItem('covers-kind', val);
    _syncCoversKindUi();
    if (!coversPanel2.classList.contains('covers-searching')) {
      _refreshCoversDisplay();
    } else if (coversSearchEl.value.trim()) {
      coversSearchEl.dispatchEvent(new Event('input'));
    }
  }

  _applyCoversSortMode(coversState._coversSortMode);
  _applyCoversKindMode(coversState._coversKindMode);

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
    _applyCoversSortMode(li.dataset.value);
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
    _applyCoversKindMode(li.dataset.value);
  });
  document.addEventListener('click', _closeCoversMenus);

  function _wireCoversFilterChip(elId, storageKey, get, set) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.setAttribute('aria-pressed', get() ? 'true' : 'false');
    el.addEventListener('click', () => {
      const next = el.getAttribute('aria-pressed') !== 'true';
      el.setAttribute('aria-pressed', next ? 'true' : 'false');
      set(next);
      localStorage.setItem(storageKey, next ? '1' : '0');
      if (!coversPanel2.classList.contains('covers-searching')) {
        _refreshCoversDisplay();
      } else if (coversSearchEl.value.trim()) {
        coversSearchEl.dispatchEvent(new Event('input'));
      }
    });
  }
  _wireCoversFilterChip('covers-filter-battlesim', 'covers-battlesim-only',
    () => coversState._coversBattleSimOnly, v => { coversState._coversBattleSimOnly = v; });
  _wireCoversFilterChip('covers-filter-livereading', 'covers-livereading-only',
    () => coversState._coversLiveReadingOnly, v => { coversState._coversLiveReadingOnly = v; });
  _wireCoversFilterChip('covers-filter-openworld', 'covers-openworld-only',
    () => coversState._coversOpenWorldOnly, v => { coversState._coversOpenWorldOnly = v; });
  _wireCoversFilterChip('covers-filter-notmine', 'covers-notmine-only',
    () => coversState._coversNotMineOnly, v => { coversState._coversNotMineOnly = v; });
  // Only makes sense with a logged-in library to compare against - same
  // gating as the Favorites kind-mode option elsewhere in this function.
  const notMineEl = document.getElementById('covers-filter-notmine');
  if (notMineEl) notMineEl.style.display = (getToken()) ? '' : 'none';
}
