import { test } from 'node:test';
import assert from 'node:assert/strict';

test('anthology cover badges include contained media', async () => {
  const saved = { window: globalThis.window, localStorage: globalThis.localStorage };
  globalThis.window = { innerWidth: 1280, matchMedia: () => ({ matches: false }) };
  globalThis.localStorage = { getItem: () => null };
  try {
    const { _makeCoverThumbHTML } = await import('../../../public/js/covers/markup.js');
    const { _coversFingerprint } = await import('../../../public/js/covers/data.js');
    const { _buildSeriesCoverEntries } = await import('../../../public/js/covers/series.js');
    const { ageRatingFromTag } = await import('../../../public/js/content/book-labels.js');
    const anthology = { id: 1, name: 'Anthology', isContainer: true, hasPdf: true, hasLiveReading: true };
    const html = _makeCoverThumbHTML(anthology);
    assert.match(html, /cover-pdf-badge" data-badge-offset="1"/);
    const hidden = { ...anthology, hasPdf: false };
    assert.doesNotMatch(_makeCoverThumbHTML(hidden), /cover-pdf-badge/);
    assert.notEqual(_coversFingerprint([], [anthology], []), _coversFingerprint([], [hidden], []));
    assert.match(_makeCoverThumbHTML({ id: 2, name: 'Direct PDF', pdfPath: 'direct.pdf' }), /cover-pdf-badge/);
    assert.doesNotMatch(_makeCoverThumbHTML({ ...anthology, isSeries: true }), /cover-pdf-badge/);
    const labels = _makeCoverThumbHTML({ id: 2, name: 'Translation', age_rating: 18,
      is_nsfw: true, is_fan_translation: true, is_adaptation: true });
    assert.doesNotMatch(labels, /class="book-age-tag"/);
    assert.match(labels, /class="book-ft-tag" data-tooltip="Fan translation">FT</);
    assert.match(labels, /class="pub-nsfw-tag" data-tooltip="Contains explicit sexual scenes\." data-tooltip-wrap="true">NSFW</);
    assert.match(labels, /class="book-adaptation-tag" data-tooltip="Adaptation of the original work">A</);
    const tagOrder = ['book-ft-tag', 'book-adaptation-tag', 'pub-nsfw-tag'];
    assert.deepEqual(labels.match(/(?:book-age-tag|book-adaptation-tag|pub-nsfw-tag|book-ft-tag)/g), tagOrder);
    assert.doesNotMatch(_makeCoverThumbHTML({ id: 3, name: 'Unrated' }), /book-age-tag/);
    for (const [age, description] of [[3, 'All-ages'], [7, 'Mild scares'], [12, 'Intense peril'], [16, 'Vivid bloody injuries'], [18, 'Explicit sexual scenes']]) {
      const badge = _makeCoverThumbHTML({ id: 4, name: 'Rated', age_rating: age });
      assert.equal(ageRatingFromTag(`${age}+`), age);
      assert.ok(badge.includes(`data-i18n-tooltip="books.age_guidance.${age}"`));
      assert.ok(badge.includes(`data-tooltip="${description}`));
      assert.match(badge, /data-tooltip-wrap="true"/);
    }
    for (const text of ['7', '07+', '70+', '7++', '5+']) assert.equal(ageRatingFromTag(text), undefined);
    const translatedSeries = _makeCoverThumbHTML({ isSeries: true, entityId: 10, name: 'Translated series', is_fan_translation: true });
    assert.doesNotMatch(translatedSeries, /book-ft-tag/);
    const exclusive = _makeCoverThumbHTML({ id: 4266, name: 'Wakefield', is_exclusive: true, age_rating: 7 });
    assert.match(exclusive, /class="book-gte-tag" data-tooltip="Gamebook Tracker Exclusive">GTE</);
    assert.match(exclusive, /class="book-age-tag" data-age="7"/);
    assert.doesNotMatch(_makeCoverThumbHTML({ ...anthology, is_exclusive: true }), /book-gte-tag/);
    const mosaic = _makeCoverThumbHTML({ isSeries: true, entityId: 10, name: 'Series',
      coverSources: ['/1.jpg', '/2.jpg', '/3.jpg', '/4.jpg'] });
    assert.equal((mosaic.match(/<img data-src=/g) || []).length, 4);
    assert.equal((mosaic.match(/class="cover-load-bar" hidden/g) || []).length, 1);

    const series = [{ id: 10, name: 'Series' }];
    const unavailable = { id: 3, seriesId: 10, hasLiveReading: false };
    const restricted = { id: 4, seriesId: 10, hasLiveReading: true, restrictedReadingBadge: true };
    const available = { ...anthology, seriesId: 10 };
    const seriesCover = books => _makeCoverThumbHTML(_buildSeriesCoverEntries(series, books)[0]);
    assert.doesNotMatch(seriesCover([unavailable]), /cover-livereading-badge/);
    assert.match(seriesCover([unavailable, restricted]), /cover-livereading-badge" data-restricted="1"/);
    const mixed = seriesCover([restricted, available]);
    assert.match(mixed, /cover-livereading-badge" data-tooltip=/);
    assert.doesNotMatch(mixed, /data-restricted=/);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
  }
});


test('reading availability precedes battle simulators and PDF badges', async () => {
  const saved = { window: globalThis.window, localStorage: globalThis.localStorage };
  globalThis.window = { innerWidth: 1280, matchMedia: () => ({ matches: false }) };
  globalThis.localStorage = { getItem: () => null };
  try {
    const { _makeCoverThumbHTML } = await import('../../../public/js/covers/markup.js');
    const { _seriesRowBadges } = await import('../../../public/js/covers/badges.js');
    const book = { id: 1, name: 'Book', hasBattleSim: true, hasLiveReading: true, pdfPath: 'book.pdf' };
    const cover = _makeCoverThumbHTML(book);
    assert.deepEqual(cover.match(/cover-(?:livereading|battlesim|pdf)-badge/g), [
      'cover-livereading-badge', 'cover-battlesim-badge', 'cover-pdf-badge',
    ]);
    assert.match(cover, /cover-battlesim-badge" data-badge-offset="1"/);
    assert.match(cover, /cover-pdf-badge" data-badge-offset="2"/);
    assert.doesNotMatch(_makeCoverThumbHTML({ ...book, hasLiveReading: false }), /cover-battlesim-badge" data-badge-offset/);
    assert.deepEqual(_seriesRowBadges(book).match(/book-(?:livereading|battlesim|pdf)-badge/g), [
      'book-livereading-badge', 'book-battlesim-badge', 'book-pdf-badge',
    ]);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
  }
});
