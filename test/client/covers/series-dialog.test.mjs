import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { coverThumbnailUrl } from '../../../public/js/covers/thumbnail.js';
const source = readFileSync(new URL('../../../public/js/covers/series-dialog.js', import.meta.url), 'utf8')
  .replace(/^import .*;\n/gm, '').replace('export function ', 'function ');
const rowDetails = readFileSync(new URL('../../../public/js/covers/badges.js', import.meta.url), 'utf8')
  .match(/^export function childBookRowDetails[\s\S]*?^}/m)[0].replace('export ', '');
function render({ moderator = true, admin = false, isPublic = true, loggedIn = true, isOwner = false, books = [], nsfwBooks = [], nsfwSeries = false } = {}) {
  let click, args;
  const refreshes = [];
  const editButton = { addEventListener: (_type, handler) => { click = handler; } };
  const body = { style: {}, html: '', set innerHTML(html) { this.html = html; },
    querySelector(selector) {
      if (selector === '#edit-public-series-btn' && this.html.includes('id="edit-public-series-btn"')) {
        return editButton;
      }
      return null;
    }, querySelectorAll: () => [],
  };
  const title = {};
  runInNewContext(rowDetails + '\n' + source + '\nrenderSeriesActivity(data);', {
    data: { id: 12, name: 'Series', description: 'Blurb', isPublic, isOwner, isOpenWorld: true, books },
    document: { getElementById: id => id === 'pub-modal-body' ? body : id === 'pub-modal-title' ? title : { style: {} } },
    getToken: () => loggedIn ? 'token' : null, escapeHtml: String, coverThumbnailUrl, t: key => key, publicEntryLinks: () => '',
    _seriesRowBadges: item => item.hasLiveReading ? '<span class="reading-badge">Reading</span>' : '',
    publicBookTags: item => (item.isSeries ? nsfwSeries : nsfwBooks.includes(item.id)) ? '<span class="pub-nsfw-tag">NSFW</span>' : '',
    openSeriesActivity: (...values) => refreshes.push(values),
    coversState: { _hooks: { getIsModerator: () => moderator, getIsAdmin: () => admin,
      getCachedAllSeries: () => [], openEditSeriesModal: (...values) => { args = values; } } },
  });
  return { body, title, click, refreshes, get args() { return args; } };
}
test('mixed public series label only flagged members, and flagged series label the header', () => {
  const books = [{ id: 1, name: 'Flagged', hasLiveReading: true }, { id: 2, name: 'Unflagged' }];
  const mixed = render({ books, nsfwBooks: [1] });
  assert.doesNotMatch(mixed.title.innerHTML, /pub-nsfw-tag/);
  assert.match(mixed.body.html, /Flagged<\/span>\s*<span class="child-row-badges"><span class="pub-nsfw-tag">NSFW<\/span><span class="child-row-media"><span class="reading-badge">/);
  assert.equal(mixed.body.html.match(/pub-nsfw-tag/g).length, 1);
  assert.match(render({ books, nsfwBooks: [1, 2], nsfwSeries: true }).title.innerHTML, /pub-nsfw-tag/);
});
test('series identify anthologies beside the title even before expansion and count volumes separately', () => {
  const anthology = { id: 9, name: 'Collected stories', isContainer: true, seriesNumber: '1',
    childCount: 9, children: [{ id: 10, name: 'First story', bookOrder: 5, totalSections: 30 }] };
  const { body, title } = render({ books: [anthology] });
  assert.match(title.innerHTML, /class="feed-series-tag">stats.series<\/span>/);
  assert.match(body.html, /1 feed.noun.anthology in series/);
  assert.match(body.html, /Collected stories .*#1<\/span> <span class="feed-anthology-tag">feed.noun.anthology<\/span>/);
  assert.match(body.html, /First story <span class="child-row-num">#5<\/span>/);
  assert.match(body.html, /class="child-row-sections">9 books<\/span>/);
  assert.match(body.html, /aria-expanded="false"/);
  const mixed = render({ books: [anthology, { id: 3, name: 'Novel' }, { ...anthology, id: 4, children: [] }] });
  assert.match(mixed.body.html, /1 book · 2 feed.noun.anthologies in series/);
  assert.equal(mixed.body.html.match(/class="feed-anthology-tag"/g).length, 2);
});

test('public series dialog loads thumbnails for books and anthologies and preserves preview metadata', () => {
  const { body } = render({ books: [
    { id: 1, name: 'Book', coverUrl: '/covers/book.jpg' },
    { id: 2, name: 'Anthology', coverUrl: '/covers/anthology.jpg', isContainer: true,
      children: [{ id: 3, name: 'Child', coverUrl: '/covers/child.jpg' }] },
  ] });
  assert.match(body.html, /class="book-modal-cover" src="\/cover-thumbs\/book\.jpg"/);
  assert.match(body.html, /class="book-modal-cover" src="\/cover-thumbs\/anthology\.jpg"/);
  assert.match(body.html, /data-cover-preview-url="\/covers\/book\.jpg" data-cover-preview-title="Book"/);
  assert.match(body.html, /data-cover-preview-url="\/covers\/anthology\.jpg" data-cover-preview-title="Anthology"/);
  assert.doesNotMatch(body.html, /data-cover-preview-url="\/covers\/child\.jpg"/);
});

test('series show role labels only when editing another owner\'s series', () => {
  for (const role of ['admin', 'moderator']) {
    const options = { moderator: false, [role]: true };
    assert.match(render(options).body.html, new RegExp((role === 'admin' ? 'Gamemaster' : 'Lorekeeper') + ' Edit'));
    const own = render({ ...options, isOwner: true });
    assert.doesNotMatch(own.body.html, /Gamemaster Edit|Lorekeeper Edit|color:#f5a623/);
    assert.match(own.body.html, /✎ covers.edit_series/);
  }
  assert.equal(typeof render({ moderator: false, isOwner: true }).click, 'function');
});
test('catalog series editor is available to moderators without library membership and preserves open-world mode', () => {
  const dialog = render();
  assert.equal(typeof dialog.click, 'function'); dialog.click();
  assert.deepEqual(Array.from(dialog.args).slice(0, 5), [12, 'Series', 'Blurb', true, true]);
  assert.equal(typeof dialog.args[5], 'function');
  for (const options of [{ moderator: false }, { isPublic: false }, { loggedIn: false }]) {
    assert.equal(render(options).click, undefined);
  }
  assert.equal(typeof render({ moderator: false, admin: true }).click, 'function');
});

test('saving from public series info reloads the same open dialog with its saved name', async () => {
  const d = render(); d.click();
  await d.args[5]('Renamed series');
  assert.deepEqual(d.refreshes, [[12, 'Renamed series']]);
});

test('a delayed save cannot reopen a closed or replaced public series dialog', async () => {
  const d = render(); d.click();
  d.body.innerHTML = 'Different public dialog';
  await d.args[5]('Renamed series');
  assert.deepEqual(d.refreshes, []);
});
