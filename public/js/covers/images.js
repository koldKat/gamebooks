import { coversState } from './state.js';

// Bound cached blob URLs and revoke evicted entries.
const _coverBlobUrlCache    = new Map();
const _coverFetchPromiseCache = new Map();
// Keep recent fetches without retaining the whole scrolled catalog.
const _COVER_BLOB_CACHE_MAX = 24;

// Evict covers FIFO; the panel is typically scrolled linearly.
export function _cacheCoverBlobUrl(url, blobUrl) {
  _coverBlobUrlCache.set(url, blobUrl);
  while (_coverBlobUrlCache.size > _COVER_BLOB_CACHE_MAX) {
    const oldestUrl = _coverBlobUrlCache.keys().next().value;
    URL.revokeObjectURL(_coverBlobUrlCache.get(oldestUrl));
    _coverBlobUrlCache.delete(oldestUrl);
  }
}

export function _setSeriesCoverVisibility(thumb, visible) {
  const images = [...thumb.querySelectorAll('img[data-src]')];
  if (!images.length) return;
  const bar = thumb.querySelector('.cover-load-bar');

  if (!visible) {
    bar.hidden = true;
    for (const img of images) {
      img.classList.remove('is-loaded');
      img.onload = img.onerror = null;
      img.removeAttribute('src');
    }
    return;
  }

  const updateProgress = () => {
    const finished = images.filter(img => img.hasAttribute('src') && img.complete).length;
    bar.style.width = `${Math.max(12, finished / images.length * 100)}%`;
    bar.hidden = finished === images.length;
  };
  for (const img of images) {
    if (img.hasAttribute('src')) continue;
    img.onload = img.onerror = () => {
      if (!img.hasAttribute('src')) return;
      if (img.naturalWidth) img.classList.add('is-loaded');
      updateProgress();
    };
    img.src = img.dataset.src;
    if (img.complete && img.naturalWidth) img.classList.add('is-loaded');
  }
  updateProgress();
}

// Unload decoded images well outside the viewport.
export function _ensureThumbVisibilityObserver() {
  if (coversState._thumbVisibilityObserver) return coversState._thumbVisibilityObserver;
  const panel = document.getElementById('covers-panel');
  if (!panel) return null;
  coversState._thumbVisibilityObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const thumb = entry.target;
      if (thumb.isConnected === false) continue;
      if (thumb.dataset.seriesCoverSources) {
        _setSeriesCoverVisibility(thumb, entry.isIntersecting);
        continue;
      }
      const img   = thumb.querySelector('img');
      const url   = thumb.dataset.coverUrl;
      if (!img || !url) continue;
      if (entry.isIntersecting) {
        if (!img.src) _enqueueCoverLoad(url, img, thumb.querySelector('.cover-load-bar'));
      } else {
        img._coverLoadVersion = (img._coverLoadVersion || 0) + 1;
        if (img.src) {
          img.removeAttribute('src');
          img.style.opacity = '0';
        }
      }
    }
  }, { root: panel, rootMargin: '140px 0px 320px', threshold: 0 });
  return coversState._thumbVisibilityObserver;
}

// ── Cover blob/fetch caching ───────────────────────────────────────────────────
function _showFallbackCover(url, img, bar, canApply) {
  if (!canApply()) return;
  bar.style.opacity = '0';
  img.onload = () => { if (canApply()) img.style.opacity = '1'; };
  img.src = url;
}

export async function _loadCoverWithProgress(url, img, bar, canApply = () => true) {
  if (!canApply()) return;
  if (_coverBlobUrlCache.has(url)) {
    bar.style.transition = 'none';
    bar.style.width = '0';
    bar.style.opacity = '0';
    img.style.opacity = '1';
    img.src = _coverBlobUrlCache.get(url);
    return;
  }

  if (_coverFetchPromiseCache.has(url)) {
    try {
      const blobUrl = await _coverFetchPromiseCache.get(url);
      if (!canApply()) return;
      if (!blobUrl) throw new Error('Cover prefetch failed');
      bar.style.transition = 'none';
      bar.style.width = '0';
      bar.style.opacity = '0';
      img.style.opacity = '1';
      img.src = blobUrl;
      return;
    } catch {
      _showFallbackCover(url, img, bar, canApply);
      return;
    }
  }

  const loadPromise = (async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Cover request failed');
    const total    = parseInt(response.headers.get('Content-Length'), 10) || 0;
    const reader   = response.body.getReader();
    const chunks   = [];
    let received   = 0;

    if (canApply()) {
      bar.style.transition = 'none';
      bar.style.width      = '0';
      bar.style.opacity    = '1';
    }

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      const pct = total ? Math.min(98, (received / total) * 100) : null;
      if (canApply()) {
        bar.style.transition = 'width 0.15s ease';
        bar.style.width      = (pct !== null ? pct : Math.min(98, bar._fakeP = ((bar._fakeP || 0) + 15))) + '%';
      }
    }

    const blobUrl = URL.createObjectURL(new Blob(chunks));
    _cacheCoverBlobUrl(url, blobUrl);
    return blobUrl;
  })();
  _coverFetchPromiseCache.set(url, loadPromise);

  try {
    const blobUrl = await loadPromise;
    if (!canApply()) return;
    bar.style.transition = 'width 0.1s ease';
    bar.style.width      = '100%';
    img.onload = () => { if (canApply()) img.style.opacity = '1'; };
    img.src    = blobUrl;
    setTimeout(() => {
      if (!canApply()) return;
      bar.style.transition = 'opacity 0.3s ease';
      bar.style.opacity    = '0';
    }, 150);
  } catch {
    _showFallbackCover(url, img, bar, canApply);
  } finally {
    _coverFetchPromiseCache.delete(url);
  }
}

export function _preloadCoverBlob(url) {
  if (_coverBlobUrlCache.has(url) || _coverFetchPromiseCache.has(url)) return;
  const p = fetch(url)
    .then(r => { if (!r.ok) throw new Error('Cover prefetch failed'); return r.blob(); })
    .then(b => { const bu = URL.createObjectURL(b); _cacheCoverBlobUrl(url, bu); _coverFetchPromiseCache.delete(url); return bu; })
    .catch(() => { _coverFetchPromiseCache.delete(url); });
  _coverFetchPromiseCache.set(url, p);
}

export function _enqueueCoverLoad(url, img, bar) {
  const version = img._coverLoadVersion = (img._coverLoadVersion || 0) + 1;
  coversState._coversPanelQueue.push({ url, img, bar, version });
  if (!coversState._coversPanelRunning) {
    coversState._coversPanelRunning = true;
    const gen = coversState._coversPanelGen;
    (async () => {
      while (coversState._coversPanelQueue.length) {
        if (gen !== coversState._coversPanelGen) return;
        const item = coversState._coversPanelQueue.shift();
        const next = coversState._coversPanelQueue[0];
        if (next && next.img.isConnected !== false && next.version === next.img._coverLoadVersion) {
          _preloadCoverBlob(next.url);
        }
        await _loadCoverWithProgress(item.url, item.img, item.bar, () =>
          gen === coversState._coversPanelGen && item.img.isConnected !== false && item.version === item.img._coverLoadVersion);
      }
      if (gen === coversState._coversPanelGen) coversState._coversPanelRunning = false;
    })();
  }
}
