import { coverThumbnailUrl } from './thumbnail.js';
import { _isMobile } from './helpers.js';
import { escapeHtml } from '../core/util.js';

export function _initCoverPreview() {
  // Cover hover preview
  const _coverPopup      = document.getElementById('cover-preview-popup');
  const _coverPopupImg   = document.getElementById('cover-preview-popup-img');
  const _coverPopupSeries = document.getElementById('cover-preview-popup-series');
  const _coverPopupTitle = document.getElementById('cover-preview-popup-title');
  let activeSeriesThumb = null;
  let activeSingleAnchor = null;
  const positionPopup = anchorEl => {
    const rect = anchorEl.getBoundingClientRect();
    const width = _coverPopup.offsetWidth;
    const right = rect.right + 8;
    const left = right + width <= window.innerWidth - 8 ? right : rect.left - width - 8;
    const top = Math.min(rect.top, window.innerHeight - _coverPopup.offsetHeight - 8);
    _coverPopup.style.left = Math.max(8, Math.min(left, window.innerWidth - width - 8)) + 'px';
    _coverPopup.style.top = Math.max(8, top) + 'px';
  };
  const _hideCoverPopup = () => {
    activeSeriesThumb = null;
    activeSingleAnchor = null;
    _coverPopup.classList.remove('visible', 'series-preview');
    _coverPopupImg.onload = null;
    _coverPopupImg.removeAttribute('src');
    if (_coverPopupSeries) _coverPopupSeries.innerHTML = '';
  };
  // Show the single-cover (non-series) enlarge popup anchored to `anchorEl`.
  // Shared by the covers-panel thumbs and the book info dialog's header cover.
  const _showSingleCoverPopup = (anchorEl, coverUrl, title) => {
    if (activeSingleAnchor === anchorEl) return;
    activeSeriesThumb = null;
    activeSingleAnchor = anchorEl;
    if (_coverPopupSeries?.firstChild) _coverPopupSeries.replaceChildren();
    _coverPopup.classList.remove('series-preview');
    _coverPopupTitle.textContent = title || '';
    _coverPopup.classList.add('visible');
    _coverPopupImg.onload = () => {
      if (activeSingleAnchor === anchorEl) positionPopup(anchorEl);
    };
    _coverPopupImg.src = coverUrl;
    positionPopup(anchorEl);
  };
  document.getElementById('covers-panel').addEventListener('mouseover', e => {
    // Skip hover previews on mobile; synthetic mouseover can swallow the intended tap.
    if (_isMobile()) return;
    const thumb = e.target.closest('.cover-thumb');
    if (!thumb) { _hideCoverPopup(); return; }
    if (thumb.dataset.seriesId) {
      if (activeSeriesThumb === thumb) return;
      const raw = thumb.dataset.seriesCoverSources;
      let sources = [];
      try { sources = raw ? JSON.parse(raw) : []; } catch (_) {}
      if (!sources.length) { _hideCoverPopup(); return; }
      activeSingleAnchor = null;
      activeSeriesThumb = thumb;
      const title = thumb.dataset.seriesName || '';
      const useSingleSeriesCover = sources.length < 4;
      _coverPopupImg.removeAttribute('src');
      _coverPopup.classList.add('series-preview');
      _coverPopupSeries.innerHTML =
        (useSingleSeriesCover
          ? `<div class="cover-series-grid cover-series-grid--single">` +
              `<div class="cover-series-cell"><img src="${escapeHtml(coverThumbnailUrl(sources[0]))}" alt=""></div>` +
            `</div>`
          : `<div class="cover-series-grid">` +
              sources.map(src => `<div class="cover-series-cell"><img src="${escapeHtml(coverThumbnailUrl(src))}" alt=""></div>`).join('') +
              Array.from({ length: Math.max(0, 4 - sources.length) }, () => `<div class="cover-series-cell"></div>`).join('') +
            `</div>`);
      _coverPopupTitle.textContent = title;
      _coverPopup.classList.add('visible');
      positionPopup(thumb);
      return;
    }
    const coverUrl = thumb.dataset.coverUrl;
    const img = thumb.querySelector('img');
    if (!coverUrl || !img || img.style.opacity !== '1') { _hideCoverPopup(); return; }
    _showSingleCoverPopup(thumb, coverThumbnailUrl(coverUrl), thumb.dataset.bookName || thumb.dataset.seriesName || '');
  });
  document.getElementById('covers-panel').addEventListener('mouseout', e => {
    const fromThumb = e.target.closest('.cover-thumb');
    if (!fromThumb) return;
    const toThumb = e.relatedTarget?.closest?.('.cover-thumb');
    if (toThumb !== fromThumb) _hideCoverPopup();
  });
  document.getElementById('covers-panel').addEventListener('mouseleave', _hideCoverPopup);

  // Dialog and library rows use the same popup, with no image loaded until hover.
  const selector = '.book-modal-cover, [data-cover-preview-url]';
  const previewAnchor = target => {
    if (target?.closest?.('[data-tooltip], .star-rating')) return null;
    return target?.closest?.(selector) ?? null;
  };
  for (const root of [document.getElementById('public-modal-overlay'), document.getElementById('books-list')]) {
    if (!root) continue;
    root.addEventListener('mouseover', e => {
      if (_isMobile()) return;
      const cov = previewAnchor(e.target);
      if (!cov) { _hideCoverPopup(); return; }
      const url = cov.dataset.coverPreviewUrl || cov.getAttribute('src');
      if (!url) { _hideCoverPopup(); return; }
      const title = cov.dataset.coverPreviewTitle || cov.getAttribute('alt') || '';
      _showSingleCoverPopup(cov, cov.dataset.coverPreviewUrl ? coverThumbnailUrl(url) : url, title);
    });
    root.addEventListener('mouseout', e => {
      if (activeSingleAnchor && previewAnchor(e.relatedTarget) !== activeSingleAnchor) _hideCoverPopup();
    });
    root.addEventListener('mouseleave', _hideCoverPopup);
    root.addEventListener('click', _hideCoverPopup, true);
    root.addEventListener('scroll', _hideCoverPopup, true);
  }

}
