import { coversState } from './state.js';
import { loadCoverThumbnail } from './thumbnail.js';

function releaseCover(image) {
  image.onload = image.onerror = null;
  image.removeAttribute('src');
}

export function _setSeriesCoverVisibility(thumb, visible) {
  const images = [...thumb.querySelectorAll('img[data-src]')];
  if (!images.length) return;
  const bar = thumb.querySelector('.cover-load-bar');
  if (!visible) {
    bar.hidden = true;
    for (const image of images) {
      image.classList.remove('is-loaded');
      releaseCover(image);
    }
    return;
  }

  const updateProgress = () => {
    const finished = images.filter(image => image.hasAttribute('src') && image.complete).length;
    bar.style.width = `${Math.max(12, finished / images.length * 100)}%`;
    bar.hidden = finished === images.length;
  };
  for (const image of images) {
    if (image.hasAttribute('src')) continue;
    loadCoverThumbnail(image.dataset.src, image, success => {
      if (success) image.classList.add('is-loaded');
      updateProgress();
    });
  }
  updateProgress();
}

export function showCoverTile(url, image, bar) {
  if (image.hasAttribute('src')) return;
  bar.hidden = false;
  bar.style.width = '25%';
  loadCoverThumbnail(url, image, success => {
    image.style.opacity = success ? '1' : '0';
    bar.hidden = true;
  });
}

// Keep image URLs attached only near the scrolling panel's viewport.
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
      const image = thumb.querySelector('img');
      const url = thumb.dataset.coverUrl;
      if (!image || !url) continue;
      const bar = thumb.querySelector('.cover-load-bar');
      if (entry.isIntersecting) {
        showCoverTile(url, image, bar);
      } else {
        releaseCover(image);
        image.style.opacity = '0';
        bar.hidden = true;
      }
    }
  }, { root: panel, rootMargin: '140px 0px 320px', threshold: 0 });
  return coversState._thumbVisibilityObserver;
}
