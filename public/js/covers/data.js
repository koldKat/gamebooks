import { _buildSeriesCoverEntries } from './series.js';
import { coverLanguageCodes } from './search-filters.js';
import { syncCoverLanguageSettings, selectedCoverLanguages, _effectiveCoversKindMode, _visibleCoverItems } from './filters.js';
import { _refreshCoversDisplay, _stopLazy } from './grid.js';
import { _resetLandingCoverQueue, _startLandingCoverRotation, refreshLandingCoverVisibility } from './background.js';
import { coversState } from './state.js';
import { getToken } from '../core/state.js';
import { naturalCompare } from '../core/sort.js';
import { fetchPublic as publicFetch } from '../core/util.js';
import { loadNsfwCatalog, filterNsfwPublicBooks, hideNsfwBooks, nsfwVisibilityKey } from '../content/nsfw.js';

let _coversDataFingerprint = '';
let _loadCoversInFlight  = false;
let _loadCoversPending   = null;
let _coversAutoRefreshPaused = false;
let _catalogSource = null;

function _applyCatalogVisibility(covers, publicBooks, publicSeries) {
  coversState._allBooks = publicBooks;
  coversState._coverMetadata = new Map(publicBooks.map(book => [String(book.id), book]));
  const openWorldIds = new Set(publicSeries.filter(s => s.is_open_world).map(s => s.id));
  for (const book of coversState._allBooks) book.isOpenWorld = openWorldIds.has(book.seriesId);
  _catalogSource = {
    allSeriesCovers: _buildSeriesCoverEntries(publicSeries, publicBooks),
    safeSeriesCovers: _buildSeriesCoverEntries(publicSeries, filterNsfwPublicBooks(publicBooks, true)),
  };
  coversState._unfilteredSeriesCovers = _catalogSource.allSeriesCovers;
  coversState._allSeriesCovers = hideNsfwBooks() ? _catalogSource.safeSeriesCovers : _catalogSource.allSeriesCovers;
  coversState._allCovers = covers;
}

// Visibility changes reuse the already loaded catalog, without fetching it again.
export function refreshNsfwCatalogDisplay() {
  if (!_catalogSource) return false;
  coversState._allSeriesCovers = hideNsfwBooks() ? _catalogSource.safeSeriesCovers : _catalogSource.allSeriesCovers;
  _refreshCoversDisplay();
  _resetLandingCoverQueue();
  return true;
}

// Pause refreshes during multi-step media mutations, then render the settled state once.
export function pauseCoversAutoRefresh() { _coversAutoRefreshPaused = true; }
export function resumeCoversAutoRefresh() { _coversAutoRefreshPaused = false; }
export function _refreshPublicCatalogIfVisible() {
  const wrapper = document.getElementById('landing-wrapper');
  if (!wrapper) return;
  if (wrapper.style.display === 'none') return;
  loadCovers({ force: true });
}

export function _isLandingBooksViewVisible() {
  // Creation publishes one settled refresh after its media uploads finish.
  if (['add-book-overlay', 'add-comp-overlay'].some(id => {
    const overlay = document.getElementById(id);
    return overlay?.dataset?.createBusy === 'true' && overlay.classList.contains('active');
  })) return false;
  const landingVisible = document.getElementById('landing-wrapper')?.style.display !== 'none';
  const mainHidden = document.getElementById('main-screen')?.style.display === 'none';
  const booksVisible = document.getElementById('books-screen')?.style.display !== 'none';
  const loginVisible = document.getElementById('login-screen')?.style.display !== 'none';
  return landingVisible && mainHidden && (booksVisible || loginVisible);
}

export function _visibleCoverItemsExport() { return _visibleCoverItems(); }

// ── Load covers API ────────────────────────────────────────────────────────────
// Include searchable metadata and filter/sort inputs, but not ownership
// popularity counters: other players adding books must not rebuild this grid.
export function _coversFingerprint(covers, books, series) {
  const sortRows = rows => [...rows].sort((a, b) => {
    const aId = a[0] ?? 0;
    const bId = b[0] ?? 0;
    if (aId !== bId) return aId - bId;
    return naturalCompare(String(a[1] ?? ''), String(b[1] ?? ''));
  });
  return JSON.stringify({
    nsfw: nsfwVisibilityKey(),
    covers: sortRows((Array.isArray(covers) ? covers : []).map(c => [c.id, c.name, c.coverUrl || c.cover_path || '', c.createdAt || c.created_at || 0, c.isContainer ? 1 : 0, c.language || ''])),
    books: sortRows((Array.isArray(books) ? books : []).map(b => [
      b.id, b.name, b.coverUrl || b.cover_path || '', b.createdAt || b.created_at || 0,
      b.seriesId || b.series_id || 0, b.isContainer ? 1 : (b.is_container ? 1 : 0),
      b.pdfPath || '', b.authors || '', b.seriesName || '', b.seriesNumber || '', b.description || '', b.language || '',
      !!b.hasPdf,
      b.childNames || [], b.childIds || [], b.totalSections || 0,
      !!b.hasBattleSim, !!b.hasLiveReading, b.restrictedReadingBadge || false, !!b.externalOnly,
    ])),
    series: sortRows((Array.isArray(series) ? series : []).map(s => [
      s.id, s.name, s.description || '', !!s.is_open_world, !!s.is_adaptation,
      s.createdAt || 0, s.book_count ?? null, s.total_sections ?? null,
    ])),
  });
}

export async function loadCovers({ force = true } = {}) {
  if (_coversAutoRefreshPaused) return;
  if (_loadCoversInFlight) {
    _loadCoversPending = { force: force || (_loadCoversPending?.force ?? false) };
    return;
  }
  _loadCoversInFlight = true;
  const panel = document.getElementById('covers-panel');
  const grid  = document.getElementById('covers-grid');
  if (!panel || !grid) { _loadCoversInFlight = false; _drainPendingLoadCovers(); return; }
  try {
    const noStore = { cache: 'no-store' };
    const requestToken = getToken();
    // Send the auth token for gated per-player PDF metadata.
    const _auth = requestToken ? { headers: { Authorization: `Bearer ${requestToken}` } } : {};
    const [coversRes, booksRes, seriesRes] = await Promise.all([
      publicFetch('/api/public/covers?view=shelf', noStore),
      publicFetch('/api/public/books?view=shelf', { ...noStore, ..._auth }),
      publicFetch('/api/public/series?view=shelf', noStore),
      loadNsfwCatalog({ force: true }),
    ]);
    if (![coversRes, booksRes, seriesRes].every(res => res.ok)) throw new Error('Catalog request failed');
    const covers = await coversRes.json();
    const publicBooks = await booksRes.json();
    const publicSeries = await seriesRes.json();
    if (_coversAutoRefreshPaused) return;
    if (requestToken !== getToken()) {
      _loadCoversPending = { force: true };
      return;
    }
    if (![covers, publicBooks, publicSeries].every(Array.isArray)) throw new Error('Invalid catalog response');
    const previousLanguages = selectedCoverLanguages().join(',');
    const detected = (coversRes.headers.get('X-Default-Cover-Languages') ?? '').split(',');
    coversState._detectedCoverLanguages = [...new Set(['en', ...detected.filter(code => coverLanguageCodes.includes(code))])];
    const languageVisibilityChanged = previousLanguages !== selectedCoverLanguages().join(',');
    if (languageVisibilityChanged) syncCoverLanguageSettings();
    const nextFingerprint = _coversFingerprint(covers, publicBooks, publicSeries);
    // Empty caches must be populated even if their fingerprint matches.
    // Commit the fingerprint only after applying data to a visible landing
    // view; hidden-page fetches must not mark unapplied data as current.
    const cachesEmpty = !coversState._allBooks.length && !coversState._allCovers.length && !coversState._allSeriesCovers.length;
    const dataChanged = nextFingerprint !== _coversDataFingerprint || cachesEmpty;
    // Fetch on forced refresh, but skip identical redraws.
    // Restore panel visibility even when the cached data is unchanged.
    if (!dataChanged) {
      if (_isLandingBooksViewVisible() && (covers.length || coversState._allBooks.length || coversState._allSeriesCovers.length)) {
        panel.classList.add('active');
        document.getElementById('covers-toggle')?.classList.add('visible');
        if (languageVisibilityChanged) {
          _refreshCoversDisplay();
          refreshLandingCoverVisibility();
        }
      }
      return;
    }
    if (!_isLandingBooksViewVisible()) return;
    _applyCatalogVisibility(covers, publicBooks, publicSeries);
    window.dispatchEvent(new Event('covers-catalog-updated'));
    if (!covers.length && !coversState._allBooks.length && !coversState._allSeriesCovers.length) {
      _stopLazy();
      grid.innerHTML = '';
      _resetLandingCoverQueue();
      _coversDataFingerprint = nextFingerprint;
      panel.classList.remove('active');
      document.getElementById('covers-toggle')?.classList.remove('visible');
      return;
    }
    const kindLabel = document.getElementById('covers-kind-label');
    const kindMenu = document.getElementById('covers-kind-menu');
    if (kindLabel && kindMenu) {
      const effective = _effectiveCoversKindMode();
      const kindLabels = { all: 'All', books: 'Books', anthologies: 'Anthologies', series: 'Series', favorites: 'Favorites' };
      kindLabel.textContent = kindLabels[effective] || effective;
      kindMenu.querySelectorAll('li').forEach(li => li.classList.toggle('active', li.dataset.value === effective));
      const favLi = kindMenu.querySelector('li[data-value="favorites"]');
      if (favLi) favLi.style.display = (getToken()) ? '' : 'none';
    }
    const notMineEl2 = document.getElementById('covers-filter-notmine');
    if (notMineEl2) notMineEl2.style.display = (getToken()) ? '' : 'none';
    panel.classList.add('active');
    document.getElementById('covers-toggle').classList.add('visible');
    _refreshCoversDisplay();
    _coversDataFingerprint = nextFingerprint;
    if (dataChanged) _resetLandingCoverQueue();
    if (languageVisibilityChanged) refreshLandingCoverVisibility();
    else _startLandingCoverRotation();
  } catch (_) {
    if (!coversState._allBooks.length && !coversState._allCovers.length && !coversState._allSeriesCovers.length) panel.classList.remove('active');
  } finally {
    _loadCoversInFlight = false;
    _drainPendingLoadCovers();
  }
}

export function _drainPendingLoadCovers() {
  if (!_loadCoversPending) return;
  const opts = _loadCoversPending;
  _loadCoversPending = null;
  loadCovers(opts);
}
