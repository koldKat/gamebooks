import { _ensureThumbVisibilityObserver, _setSeriesCoverVisibility, showCoverTile } from './images.js';
import { _visibleCoverItems, _sortedAllBooks, _randomizedCoverItems, _getOwnedCoverBookIds, _isNotInMyBooks } from './filters.js';
import { t } from '../i18n.js';
import { _makeCoverThumbHTML } from './markup.js';
import { _landingCoverPool, _startLandingCoverRotation } from './background.js';
import { coversState } from './state.js';

const COVER_COLUMNS = 4;
let _randomItems = null;
let _lazyResizeObserver = null;
let _lazyFrame = 0;

export function _syncCoverLibraryMembership() {
  if (!coversState._coversNotMineOnly) return;
  const grid = document.getElementById('covers-grid');
  if (!grid) return;
  const key = item => item.isSeries ? `series:${item.entityId}` : `book:${item.id}`;
  const ownedIds = _getOwnedCoverBookIds();
  const owned = new Set([...coversState._allBooks, ...coversState._allSeriesCovers]
    .filter(item => !_isNotInMyBooks(item, ownedIds)).map(key));
  if (_randomItems) _randomItems = _randomItems.filter(item => !owned.has(key(item)));
  if (coversState._lazyItems) {
    const loaded = coversState._lazyItems.slice(0, coversState._lazyOffset);
    coversState._lazyOffset = loaded.filter(item => !owned.has(key(item))).length;
    coversState._lazyItems = coversState._lazyItems.filter(item => !owned.has(key(item)));
  }
  for (const thumb of grid.querySelectorAll('.cover-thumb')) {
    const identity = thumb.dataset.seriesId ? `series:${thumb.dataset.seriesId}` : `book:${thumb.dataset.bookId}`;
    if (!owned.has(identity)) continue;
    coversState._thumbVisibilityObserver?.unobserve(thumb);
    thumb.remove();
  }
  _updateCoversCount();
  if (coversState._lazyItems) requestAnimationFrame(_refillLazyIfShort);
  else _trimCoversToFit();
}

export function _removeFavoriteThumbInPlace(favBtn) {
  const thumb = favBtn?.closest('.cover-thumb');
  if (!thumb) return;
  if (_randomItems) {
    _randomItems = _randomItems.filter(item => favBtn.dataset.favType === 'series'
      ? !(item.isSeries && Number(item.entityId) === Number(favBtn.dataset.favId))
      : !(!item.isSeries && Number(item.id) === Number(favBtn.dataset.favId)));
  }
  if (coversState._lazyItems) {
    const favType = favBtn.dataset.favType;
    const favId = Number(favBtn.dataset.favId);
    const idx = coversState._lazyItems.findIndex(item => (
      favType === 'series'
        ? (item.isSeries && Number(item.entityId) === favId)
        : (!item.isSeries && Number(item.id) === favId)
    ));
    if (idx >= 0) {
      coversState._lazyItems.splice(idx, 1);
      if (coversState._lazyOffset > idx) coversState._lazyOffset -= 1;
    }
  }
  coversState._thumbVisibilityObserver?.unobserve(thumb);
  thumb.remove();
  _updateCoversCount();
  if (coversState._lazyItems) _scheduleLazyRefill();
  else _trimCoversToFit();
}

// ── Lazy loading ───────────────────────────────────────────────────────────────
export function _updateCoversCount() {
  const countEl = document.getElementById('covers-count');
  const totalEl = document.getElementById('covers-total');
  if (!totalEl) return;
  if (coversState._lazyItems) {
    if (countEl) countEl.textContent = `${Math.min(coversState._lazyOffset, coversState._lazyItems.length).toLocaleString()} `;
    totalEl.textContent = ` (${coversState._lazyItems.length.toLocaleString()} total)`;
  } else {
    if (countEl) countEl.textContent = '';
    totalEl.textContent = ` (${_visibleCoverItems().length.toLocaleString()} total)`;
  }
}

export function _stopLazy() {
  _randomItems = null;
  const panel = document.getElementById('covers-panel');
  if (panel && coversState._lazyScrollFn) panel.removeEventListener('scroll', coversState._lazyScrollFn);
  _lazyResizeObserver?.disconnect();
  _lazyResizeObserver = null;
  if (_lazyFrame) cancelAnimationFrame(_lazyFrame);
  _lazyFrame = 0;
  coversState._lazyItems    = null;
  coversState._lazyOffset   = 0;
  coversState._lazyScrollFn = null;
  coversState._lazyGrid     = null;
  coversState._coversPanelGen++;
  coversState._thumbVisibilityObserver?.disconnect();
  coversState._thumbVisibilityObserver = null;
}

function _appendLazyCovers(limit) {
  const start = coversState._lazyOffset;
  const end = Math.min(limit, coversState._lazyItems.length);
  if (end <= start) return;
  const template = document.createElement('template');
  template.innerHTML = coversState._lazyItems.slice(start, end)
    .map(_makeCoverThumbHTML).join('');
  const thumbs = [...template.content.children];
  coversState._lazyGrid.appendChild(template.content);
  const observer = _ensureThumbVisibilityObserver();
  for (const thumb of thumbs) {
    if (thumb.dataset.coverUrl || thumb.dataset.seriesCoverSources) observer?.observe(thumb);
  }
  coversState._lazyOffset = end;
  _updateCoversCount();
}

function _scheduleLazyRefill() {
  if (_lazyFrame || !coversState._lazyItems || coversState._lazyOffset >= coversState._lazyItems.length) return;
  _lazyFrame = requestAnimationFrame(() => {
    _lazyFrame = 0;
    _refillLazyIfShort();
  });
}

// Give fast scroll gestures room to continue before the next animation frame adds rows.
export function _refillLazyIfShort() {
  const panel = document.getElementById('covers-panel');
  const grid = coversState._lazyGrid;
  if (!panel?.clientHeight || !grid || coversState._lazyOffset >= coversState._lazyItems.length) return;
  if (!coversState._lazyOffset) _appendLazyCovers(COVER_COLUMNS);
  const rowHeight = grid.firstElementChild?.getBoundingClientRect().height;
  if (!rowHeight) return;
  const gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
  const rowStep = rowHeight + gap;
  const scrollTop = Math.max(0, panel.scrollTop);
  const gridStart = grid.getBoundingClientRect().top + scrollTop;
  const viewportBottom = panel.getBoundingClientRect().top + panel.clientTop + panel.clientHeight;
  const fullRows = Math.max(1, Math.floor((viewportBottom - gridStart + gap) / rowStep));
  const scrolledRows = Math.ceil(scrollTop / rowStep);
  const renderedRows = Math.ceil(coversState._lazyOffset / COVER_COLUMNS);

  // Keep the next batch ahead of the viewport without counting its clipped row as a full row.
  if (scrolledRows && renderedRows - scrolledRows >= fullRows + Math.ceil(fullRows / 2)) return;
  _appendLazyCovers((scrolledRows + 2 * fullRows) * COVER_COLUMNS);
}

export function _startLazy(items, emptyMessage = '') {
  _stopLazy();
  const grid  = document.getElementById('covers-grid');
  const panel = document.getElementById('covers-panel');
  if (!grid || !panel) return;
  grid.innerHTML = '';
  panel.classList.add('covers-lazy');
  coversState._lazyItems  = items;
  coversState._lazyOffset = 0;
  coversState._lazyGrid   = grid;
  panel.scrollTop = 0;
  _updateCoversCount();
  if (!coversState._lazyItems.length) {
    if (emptyMessage) {
      const status = document.createElement('p');
      status.className = 'covers-search-status';
      status.setAttribute('role', 'status');
      status.textContent = emptyMessage;
      grid.appendChild(status);
    }
    return;
  }
  _refillLazyIfShort();
  coversState._lazyScrollFn = _scheduleLazyRefill;
  panel.addEventListener('scroll', _scheduleLazyRefill, { passive: true });
  _lazyResizeObserver = new ResizeObserver(_scheduleLazyRefill);
  _lazyResizeObserver.observe(panel);
}

// ── Covers rendering ───────────────────────────────────────────────────────────
export function _renderCovers(covers) {
  _stopLazy();
  const panel = document.getElementById('covers-panel');
  const grid  = document.getElementById('covers-grid');
  if (!grid || !panel) return;
  panel.classList.remove('covers-lazy');
  _randomItems = covers;
  // Measure one row before building or fetching any of the remaining cards.
  grid.innerHTML = covers.slice(0, COVER_COLUMNS).map(c => _makeCoverThumbHTML(c)).join('');
}

export function _trimCoversToFit() {
  const panel  = document.getElementById('covers-panel');
  const grid   = document.getElementById('covers-grid');
  const generation = coversState._coversPanelGen;
  requestAnimationFrame(() => {
    if (!panel || !grid || generation !== coversState._coversPanelGen) return;
    const style    = getComputedStyle(panel);
    // Measure the full controls area, including language flags when expanded.
    const topInset = grid.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientTop + panel.scrollTop;
    const padBot   = parseFloat(style.paddingBottom);
    const cellGap  = parseFloat(getComputedStyle(grid).gap) || 8;
    const available = panel.clientHeight - topInset - padBot;
    const thumbs    = grid.querySelectorAll('.cover-thumb');
    if (!thumbs.length) {
      const countEl = document.getElementById('covers-count');
      const totalEl = document.getElementById('covers-total');
      if (countEl) countEl.textContent = '0 ';
      if (totalEl) totalEl.textContent = ` (${(_randomItems || _visibleCoverItems()).length} total)`;
      return;
    }
    const cellH = thumbs[0].getBoundingClientRect().height;
    if (!cellH) return;
    const rows    = Math.max(1, Math.floor((available + cellGap) / (cellH + cellGap)));
    const visible = Math.min(_randomItems?.length ?? thumbs.length, rows * COVER_COLUMNS);
    if (_randomItems) {
      for (let i = thumbs.length; i < visible; i++) {
        grid.insertAdjacentHTML('beforeend', _makeCoverThumbHTML(_randomItems[i]));
      }
      // Never retain hidden cards or queue their images in random mode.
      const displayed = grid.querySelectorAll('.cover-thumb');
      displayed.forEach((thumb, i) => {
        if (i >= visible) { thumb.remove(); return; }
        const item = _randomItems[i];
        if (item.isSeries) {
          _setSeriesCoverVisibility(thumb, true);
          return;
        }
        const img = thumb.querySelector('img');
        if (item.coverUrl && img) {
          showCoverTile(item.coverUrl, img, thumb.querySelector('.cover-load-bar'));
        }
      });
    } else {
      thumbs.forEach((t, i) => { t.style.display = i < visible ? '' : 'none'; });
    }
    const countEl = document.getElementById('covers-count');
    const totalEl = document.getElementById('covers-total');
    if (countEl) countEl.textContent = `${visible} `;
    if (totalEl) totalEl.textContent = ` (${(_randomItems || _visibleCoverItems()).length} total)`;
  });
}

export function _refreshCoversDisplay() {
  const _searchEl = document.getElementById('covers-search');
  if (document.getElementById('covers-panel')?.classList.contains('covers-searching') && _searchEl?.value.trim()) {
    _searchEl.dispatchEvent(new Event('input'));
    return;
  }
  const nsfw = coversState._coverRatings?.includes('nsfw');
  if (coversState._coversSortMode === 'random') {
    const items = _randomizedCoverItems();
    if (!items.length && nsfw) {
      _startLazy(items, t('covers.nsfw_no_matches'));
      return;
    }
    _renderCovers(items);
    _trimCoversToFit();
  } else {
    _startLazy(_sortedAllBooks(), nsfw ? t('covers.nsfw_no_matches') : '');
  }
}

export function _updateCoversTotal() { _updateCoversCount(); }

export function _showCachedCoversPanel() {
  const panel = document.getElementById('covers-panel');
  const toggle = document.getElementById('covers-toggle');
  if (!panel) return;
  if (!coversState._allBooks.length && !coversState._allSeriesCovers.length && !coversState._allCovers.length) return;
  panel.classList.add('active');
  toggle?.classList.add('visible');
  _refreshCoversDisplay();
  if (_landingCoverPool().length) {
    // Use the effective public/owned cover pool, and do not restart an existing rotation interval.
    _startLandingCoverRotation();
  }
}
