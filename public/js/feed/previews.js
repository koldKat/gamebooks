import { coverThumbnailUrl } from '../covers/thumbnail.js';
import { escapeHtml } from '../core/util.js';
import { t } from '../i18n.js';
import { feedPreviewWidth } from '../ui-helpers/tooltip.js';

let _previewLoadCleanup = null;
let _previewSize = null;
let _previewFrame = null;
let _previewPoint = null;
function _clearPreviewLoad() {
  _previewLoadCleanup?.();
  _previewLoadCleanup = null;
}

// Hides the hover image preview (avatar/cover, wired up per-render further
// down) - shared by the normal mouseleave path and the click guard below.
export function _hideFeedPreview() {
  if (_previewFrame !== null) cancelAnimationFrame(_previewFrame);
  _previewFrame = null;
  _previewPoint = null;
  _clearPreviewLoad();
  _previewSize = null;
  const preview = document.getElementById('feed-img-preview');
  if (!preview) return;
  preview.style.display = 'none';
  preview.classList.remove('feed-img-preview--avatar');
  const previewImg = document.getElementById('feed-img-preview-img');
  const previewFooter = document.getElementById('feed-img-preview-footer');
  const previewLevel = document.getElementById('feed-img-preview-level');
  if (previewImg) {
    previewImg.removeAttribute('src');
    previewImg.style.display = 'block';
  }
  if (previewFooter) previewFooter.style.display = 'none';
  if (previewLevel) { previewLevel.textContent = ''; previewLevel.style.display = 'none'; }
}
// Dismiss on click because opening an overlay may not trigger mouseleave.
// Register once, not per feed render.
document.addEventListener('click', _hideFeedPreview);

function _positionFeedPreview(preview, ev) {
  if (!_previewSize) return;
  const { width, height } = _previewSize;
  const offset = 14;
  let x = ev.clientX + offset;
  let y = ev.clientY + offset;
  if (x + width > window.innerWidth) x = ev.clientX - width - offset;
  if (y + height > window.innerHeight) y = ev.clientY - height - offset;
  x = Math.max(0, Math.min(x, window.innerWidth - width));
  y = Math.max(0, Math.min(y, window.innerHeight - height));
  preview.style.transform = `translate(${x}px, ${y}px)`;
}

export function bindFeedPreviews(el) {
  // Hover image previews (desktop only - touch devices have no reliable mouseleave)
  const preview = document.getElementById('feed-img-preview');
  const previewImg = document.getElementById('feed-img-preview-img');
  const previewFooter = document.getElementById('feed-img-preview-footer');
  const previewLevel = document.getElementById('feed-img-preview-level');
  if (window.innerWidth > 768) el.querySelectorAll('.feed-user, [data-cover]').forEach(item => {
    const isCover = !!item.dataset.cover;
    const url = item.dataset.avatar || (isCover ? coverThumbnailUrl(item.dataset.cover) : null);
    const userLevel = item.dataset.userLevel || '';
    const userTitle = item.dataset.userTitle || '';
    const showPreview = ev => {
      _clearPreviewLoad();
      let thumbWidth = feedPreviewWidth();
      if (isCover) {
        const coverPopup = document.getElementById('cover-preview-popup');
        const fullWidth = coverPopup ? parseFloat(getComputedStyle(coverPopup).width) : 220;
        if (Number.isFinite(fullWidth)) thumbWidth = Math.max(thumbWidth, Math.round((thumbWidth + fullWidth) / 2));
      }
      if (url) {
        previewImg.decoding = 'async';
        previewImg.src = url;
        previewImg.style.display = 'block';
        previewImg.style.width  = `${thumbWidth}px`;
        previewImg.style.height = isCover ? `${Math.round(thumbWidth * 1.5)}px` : `${thumbWidth}px`;
      } else {
        previewImg.style.display = 'none';
      }
      preview.classList.toggle('feed-img-preview--avatar', !isCover);
      if (!isCover && userLevel) {
        previewFooter.style.display = 'block';
        previewLevel.innerHTML = `<span class="feed-hover-level-kicker">${t('feed.hover_level', { n: escapeHtml(userLevel) })}</span>${userTitle ? ` <span class="feed-hover-level-title">${escapeHtml(userTitle)}</span>` : ''}`;
        previewLevel.style.display = 'block';
      } else {
        previewFooter.style.display = 'none';
        previewLevel.textContent = '';
        previewLevel.style.display = 'none';
      }
      preview.style.display = 'block';
      const footerVisible = previewFooter.style.display === 'block';
      _previewSize = {
        width: Math.max(preview.offsetWidth, footerVisible ? previewFooter.offsetWidth : 0),
        height: preview.offsetHeight + (footerVisible ? previewFooter.offsetHeight + 6 : 0),
      };
      _positionFeedPreview(preview, ev);

      if (url && !previewImg.complete) {
        const bar = document.getElementById('feed-img-bar');
        const progress = bar.animate([
          { transform: 'scaleX(0)', opacity: 1 },
          { transform: 'scaleX(0.8)', opacity: 1 },
        ], {
          duration: 1500, easing: 'cubic-bezier(0.1,0.4,0.5,1)', fill: 'forwards',
        });
        const finish = () => {
          _clearPreviewLoad();
          const completion = bar.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
          _previewLoadCleanup = () => completion.cancel();
        };
        previewImg.addEventListener('load',  finish, { once: true });
        previewImg.addEventListener('error', finish, { once: true });
        _previewLoadCleanup = () => {
          progress.cancel();
          previewImg.removeEventListener('load', finish);
          previewImg.removeEventListener('error', finish);
        };
      }
    };
    item.addEventListener('mouseenter', ev => {
      if (!url && !userLevel && !userTitle) return;
      if (_previewFrame !== null) cancelAnimationFrame(_previewFrame);
      _previewPoint = ev;
      // Let the link paint its hover state before measuring or loading a preview.
      _previewFrame = requestAnimationFrame(() => {
        _previewFrame = requestAnimationFrame(() => {
          _previewFrame = null;
          const point = _previewPoint;
          _previewPoint = null;
          if (item.isConnected) showPreview(point);
        });
      });
    });
    item.addEventListener('mousemove', ev => {
      if (_previewFrame !== null) _previewPoint = ev;
      _positionFeedPreview(preview, ev);
    });
    item.addEventListener('mouseleave', _hideFeedPreview);
  });
}
