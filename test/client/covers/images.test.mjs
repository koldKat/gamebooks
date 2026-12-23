import test from 'node:test';
import assert from 'node:assert/strict';
import { coverThumbnailUrl } from '../../../public/js/covers/thumbnail.js';

globalThis.localStorage = { getItem: () => null };
globalThis.window = { matchMedia: () => ({ matches: false }) };
const { coversState } = await import('../../../public/js/covers/state.js');
const { showCoverTile, _ensureThumbVisibilityObserver } = await import('../../../public/js/covers/images.js');
const { _initCoverPreview } = await import('../../../public/js/covers/preview.js');

function image() {
  const classes = new Set();
  return {
    style: {},
    complete: false,
    dataset: {},
    classes,
    classList: { add: name => classes.add(name), remove: name => classes.delete(name) },
    hasAttribute(name) { return Object.hasOwn(this, name); },
    getAttribute(name) { return this[name]; },
    removeAttribute(name) { delete this[name]; },
  };
}

test('a missing tile thumbnail never requests the original', () => {
  const img = image(), bar = { style: {} };
  const url = '/covers/1_214.jpg';
  assert.equal(coverThumbnailUrl(url), '/cover-thumbs/1_214.jpg');
  assert.equal(coverThumbnailUrl('/covers/A book.JPEG'), '/cover-thumbs/A%20book.JPEG');
  assert.equal(coverThumbnailUrl('/covers/A%20book.JPEG?v=2'), '/cover-thumbs/A%20book.JPEG?v=2');
  assert.equal(coverThumbnailUrl('https://example.test/cover.jpg'), 'https://example.test/cover.jpg');
  showCoverTile(url, img, bar);
  assert.equal(img.src, '/cover-thumbs/1_214.jpg');
  assert.equal(bar.hidden, false);
  img.onerror();
  assert.equal(img.src, '/cover-thumbs/1_214.jpg');
  assert.equal(img.style.opacity, '0');
  assert.equal(bar.hidden, true);
});

test('hover previews load thumbnails on demand and release them when dismissed', () => {
  const savedDocument = globalThis.document;
  const panelEvents = {};
  const dialogEvents = {}, libraryEvents = {};
  const img = image();
  const popup = { style: {}, classList: img.classList };
  const elements = {
    'covers-panel': { addEventListener: (type, handler) => { panelEvents[type] = handler; } },
    'public-modal-overlay': { addEventListener: (type, handler) => { dialogEvents[type] = handler; } },
    'books-list': { addEventListener: (type, handler) => { libraryEvents[type] = handler; } },
    'cover-preview-popup': popup,
    'cover-preview-popup-img': img,
    'cover-preview-popup-series': { innerHTML: '' },
    'cover-preview-popup-title': {},
  };
  globalThis.document = { getElementById: id => elements[id] };
  try {
    _initCoverPreview();
    assert.equal(img.src, undefined);

    const tile = {
      dataset: { coverUrl: '/covers/book.jpg' },
      querySelector: () => ({ style: { opacity: '1' } }),
      getBoundingClientRect: () => ({ right: 90, top: 0 }),
    };
    panelEvents.mouseover({ target: { closest: () => tile } });
    assert.equal(img.src, '/cover-thumbs/book.jpg');
    panelEvents.mouseleave();
    assert.equal(img.src, undefined);

    tile.dataset.seriesId = '1';
    tile.dataset.seriesCoverSources = JSON.stringify(['/covers/series.jpg']);
    panelEvents.mouseover({ target: { closest: () => tile } });
    assert.match(elements['cover-preview-popup-series'].innerHTML, /src="\/cover-thumbs\/series\.jpg"/);
    panelEvents.mouseleave();
    assert.equal(elements['cover-preview-popup-series'].innerHTML, '');

    for (const events of [dialogEvents, libraryEvents]) {
      const row = { dataset: { coverPreviewUrl: '/covers/anthology.jpg', coverPreviewTitle: 'Anthology' },
        getBoundingClientRect: () => ({ left: 30, right: 90, top: 0 }) };
      const target = { closest: selector => selector.includes('[data-cover-preview-url]') ? row : null };
      events.mouseover({ target });
      assert.equal(img.src, '/cover-thumbs/anthology.jpg');
      assert.equal(elements['cover-preview-popup-title'].textContent, 'Anthology');
      events.mouseout({ relatedTarget: target });
      assert.equal(img.src, '/cover-thumbs/anthology.jpg');
      events.click();
      assert.equal(img.src, undefined);
      events.mouseover({ target: { closest: () => null } });
      assert.equal(img.src, undefined);
    }
  } finally {
    globalThis.document = savedDocument;
  }
});

test('the viewport observer unloads pending images and reloads them on return', () => {
  const savedDocument = globalThis.document, savedObserver = globalThis.IntersectionObserver;
  let notify;
  globalThis.document = { getElementById: () => ({}) };
  globalThis.IntersectionObserver = class {
    constructor(callback) { notify = callback; }
  };
  try {
    const img = image(), bar = { style: {} };
    const thumb = { dataset: { coverUrl: '/covers/book.jpg' }, querySelector: key => key === 'img' ? img : bar };
    _ensureThumbVisibilityObserver();
    notify([{ target: thumb, isIntersecting: true }]);
    assert.equal(img.src, '/cover-thumbs/book.jpg');
    const oldLoad = img.onload;
    notify([{ target: thumb, isIntersecting: false }]);
    oldLoad();
    assert.equal(img.src, undefined);
    assert.equal(img.style.opacity, '0');
    assert.equal(bar.hidden, true);

    notify([{ target: thumb, isIntersecting: true }]);
    assert.equal(img.src, '/cover-thumbs/book.jpg');
    img.onload();
    assert.equal(img.style.opacity, '1');

    const first = image(), second = image();
    first.dataset.src = '/covers/first.jpg';
    second.dataset.src = '/covers/second.jpg';
    const series = { dataset: { seriesCoverSources: '[]' }, querySelectorAll: () => [first, second], querySelector: () => bar };
    notify([{ target: series, isIntersecting: true }]);
    const oldSeriesLoad = first.onload;
    assert.equal(first.src, '/cover-thumbs/first.jpg');
    first.complete = true;
    first.onload();
    assert.equal(bar.style.width, '50%');
    second.complete = true;
    second.onerror();
    assert.equal(second.src, '/cover-thumbs/second.jpg');
    assert.equal(bar.hidden, true);
    notify([{ target: series, isIntersecting: false }]);
    oldSeriesLoad();
    assert.equal(first.classes.has('is-loaded'), false);
    assert.equal(first.src, undefined);
  } finally {
    globalThis.document = savedDocument;
    globalThis.IntersectionObserver = savedObserver;
    coversState._thumbVisibilityObserver = null;
  }
});
