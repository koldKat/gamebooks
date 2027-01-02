import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { coverThumbnailUrl } from '../../../public/js/covers/thumbnail.js';
import { bookLanguageFlag } from '../../../public/js/content/book-languages.js';

const source = readFileSync(new URL('../../../public/js/covers/book-dialog.js', import.meta.url), 'utf8')
  .replace(/^import .*;\n/gm, '').replace('export function ', 'function ');
const rowDetails = readFileSync(new URL('../../../public/js/covers/badges.js', import.meta.url), 'utf8')
  .match(/^export function childBookRowDetails[\s\S]*?^}/m)[0].replace('export ', '');
const portraitAttributes = readFileSync(new URL('../../../public/js/ui-helpers/author-portrait.js', import.meta.url), 'utf8')
  .replace(/^import .*;\n/gm, '').replace('export function ', 'function ');

function dialog({ loggedIn = false, owned = false, mobile = true, admin = false, moderator = false, ok = true, meta = {}, entries = [], nsfw = [] } = {}) {
  let editOptions;
  const events = [], requests = [], panels = new Set(['mobile-addbook-open']);
  const buttons = new Map();
  const body = {
    style: {},
    set innerHTML(html) {
      this.html = html;
      buttons.clear();
      for (const match of html.matchAll(/<button class="([^"]+)"([^>]*)>([^<]*)<\/button>/g)) {
        const button = {
          dataset: { bookId: match[2].match(/data-book-id="([^"]+)"/)?.[1] },
          textContent: match[3],
          addEventListener: (type, handler) => { button[type] = handler; },
        };
        for (const name of match[1].split(' ')) buttons.set('.' + name, button);
      }
    },
    querySelector: selector => buttons.get(selector) || null,
    querySelectorAll: () => [],
  };
  const window = { location: {} };
  const title = {};
  const context = {
    document: {
      body: { classList: { remove: (...names) => names.forEach(name => panels.delete(name)) } },
      getElementById: id => id === 'pub-modal-body' ? body : id === 'pub-modal-title' ? title : { style: {}, classList: { remove() {} } },
    },
    window,
    bookLanguageFlag,
    _destroyPubNetworks() {},
    publicEntryLinks: () => '',
    openCoverActivity: () => events.push('refresh'),
    _isMobile: () => mobile,
    _syncCoverLibraryMembership: () => events.push('membership'),
    closePublicModal: () => events.push('close'),
    escapeHtml: value => String(value), coverThumbnailUrl,
    publicName: value => value,
    t: (key, params) => key === 'covers.author_rating_votes' ? `${params.n} vote${params.s}` : key,
    _seriesRowBadges: book => book.hasLiveReading ? '<span class="reading-badge">Reading</span>' : '',
    publicBookTags: item => nsfw.includes(item.id ?? item) ? '<span class="pub-nsfw-tag">NSFW</span>' : '',
    coversState: { _hooks: {
      getIsAdmin: () => admin,
      getIsModerator: () => moderator,
      refreshBooksListOnly: async options => { if (options) assert.equal(options.afterMutation, true); events.push('library'); },
      applySavedBookResponse: async response => { assert.ok(response.ok); events.push('library'); },
      openEditBookModal: options => { editOptions = options; },
      openEditCompModal: options => { editOptions = options; },
      showLogin: () => events.push('login'),
      navigateToBook: id => events.push(id),
    } },
    apiFetch: async (url, options) => {
      requests.push({ url, options });
      return { ok, json: async () => ({ error: "Save rejected" }) };
    },
  };
  runInNewContext(rowDetails + '\n' + portraitAttributes + '\n' + source + '\nrenderCoverActivity(42, "Book", entries, null, bookMeta, loggedIn, owned);', {
    ...context, bookMeta: { isPublic: true, ...meta }, loggedIn, owned, entries,
  });
  return { body, title, buttons, events, requests, panels, window, get editOptions() { return editOptions; } };
}

test('Book Details places the edition flag between the title and content labels', () => {
  const { title } = dialog({ meta: { language: 'ja' }, nsfw: [42] });
  assert.match(title.innerHTML, /^Book&nbsp;<span class="book-language-flag" data-tooltip="Japanese"/);
  assert.match(title.innerHTML, /w40\/jp\.png" alt="Japanese".*?<\/span><span class="pub-nsfw-tag"/);
  assert.doesNotMatch(dialog().title.innerHTML, /book-language-flag/);
});

test('right-to-left book and anthology descriptions keep their direction after a Latin prefix', () => {
  for (const language of ['ar', 'he']) {
    for (const isContainer of [false, true]) {
      const description = language === 'ar' ? 'NBA: وصف الكتاب' : 'NBA: תיאור הספר';
      const { body } = dialog({ meta: { isContainer, language, description } });
      assert.match(body.html, /book-modal-description" dir="rtl">NBA:/);
    }
  }
  const child = dialog({ meta: { language: 'en', parentDescription: 'وصف المجموعة' } });
  assert.match(child.body.html, /book-modal-description" dir="auto">وصف المجموعة/);
});

test('public descriptions justify the paragraph and align its last line to the reading direction', () => {
  const css = readFileSync(new URL('../../../public/css/components/public-profile.css', import.meta.url), 'utf8');
  const descriptionStyle = css.match(/\.book-modal-description\s*\{([^}]+)\}/)?.[1] ?? '';
  assert.match(descriptionStyle, /text-align:\s*justify\s*;/);
  assert.match(descriptionStyle, /text-align-last:\s*start\s*;/);
});

test('public dialogs label the book and individual anthology children', () => {
  assert.match(dialog({ nsfw: [42] }).title.innerHTML, /pub-nsfw-tag/);
  const anthology = dialog({ nsfw: [1], meta: { isContainer: true, children: [{ id: 1, name: 'Flagged', hasLiveReading: true }, { id: 2, name: 'Unflagged' }] } });
  assert.doesNotMatch(anthology.title.innerHTML, /pub-nsfw-tag/);
  assert.match(anthology.body.html, /Flagged<\/span>\s*<span class="child-row-badges"><span class="pub-nsfw-tag">NSFW<\/span><span class="child-row-media"><span class="reading-badge">/);
  assert.equal(anthology.body.html.match(/pub-nsfw-tag/g).length, 1);
});

test('anthology titles have a pill and stories show their own printed numbers', () => {
  const { title, body } = dialog({ meta: { isContainer: true, children: [
    { id: 1, name: 'Prologue', book_order: 0 }, { id: 2, name: 'Story', book_order: 9 },
    { id: 3, name: 'Unnumbered', book_order: null },
  ] } });
  assert.match(title.innerHTML, /class="feed-anthology-tag">feed.noun.anthology<\/span>/);
  assert.match(body.html, /Prologue <span class="child-row-num">#0<\/span>/);
  assert.match(body.html, /Story <span class="child-row-num">#9<\/span>/);
  assert.match(body.html, /Unnumbered<\/span>/);
});

test('public book details and anthology sections group thousands', () => {
  const { body } = dialog({ meta: { totalSections: 1201, pages: 1562 } });
  assert.match(body.html, /1,201 sections · 1,562 pages/);
  const anthology = dialog({ meta: { isContainer: true, children: [{ id: 2, name: 'Large book', total_sections: 9999 }] } });
  assert.match(anthology.body.html, /class="child-row-sections">9,999 sections/);
});

test('anthology dialogs show child books without duplicate run cards or empty-activity notices', () => {
  const entries = [{ username: 'Reader', publicProfile: true, bookName: 'Child', bookId: 1, userId: 7,
    runs: [{ runIndex: 0, result: 'success' }] }];
  const anthology = dialog({ entries, meta: { isContainer: true, children: [{ id: 1, name: 'Child' }] } });
  assert.match(anthology.body.html, /child-row-name">Child/);
  assert.doesNotMatch(anthology.body.html, /cover-act-entry|No public activity/);
  assert.doesNotMatch(dialog({ meta: { isContainer: true } }).body.html, /No public activity/);
  assert.match(dialog({ entries }).body.html, /cover-act-entry/);
});

test('books and anthologies distinguish creator edits from role overrides, not library membership', () => {
  for (const isContainer of [false, true]) for (const role of ['admin', 'moderator']) {
    const options = { loggedIn: true, owned: true, [role]: true };
    const own = dialog({ ...options, meta: { isContainer, isOwner: true } });
    assert.doesNotMatch(own.body.html, /Gamemaster Edit|Lorekeeper Edit|color:#f5a623/);
    assert.equal(own.buttons.get('.catalog-admin-edit-btn').textContent, '✎ covers.edit_' + (isContainer ? 'anthology' : 'book'));
    const other = dialog({ ...options, meta: { isContainer, isOwner: false } });
    assert.equal(other.buttons.get('.catalog-admin-edit-btn').textContent, `✎ ${role === 'admin' ? 'Gamemaster' : 'Lorekeeper'} Edit`);
    const creator = dialog({ loggedIn: true, meta: { isContainer, isOwner: true } });
    assert.ok(creator.buttons.has('.catalog-admin-edit-btn'), 'creator edit is available without a role');
  }
});

test('signed-out public book action opens authentication without adding a book', async () => {
  const d = dialog();
  const button = d.buttons.get('.login-to-add-book-btn');
  assert.equal(button.textContent, 'covers.login_to_add_book');
  assert.equal(d.buttons.has('.add-public-book-btn'), false);
  assert.equal(d.buttons.has('.open-owned-book-btn'), false);
  await button.click();
  assert.deepEqual(d.events, ['close', 'login']);
  assert.equal(d.panels.size, 0, 'catalog panel must not cover the login screen');
  assert.deepEqual(d.requests, []);
});

test('mobile book details omit online-only actions and stories', () => {
  const online = { id: 8, name: 'Source edition', hasLiveReading: true, externalOnly: true };
  const imported = { id: 9, name: 'In-app story', hasLiveReading: true, restrictedReadingBadge: 'external' };
  const owned = meta => dialog({ loggedIn: true, owned: true, meta });
  assert.equal(owned(online).buttons.has('.open-owned-book-btn'), false);
  assert.ok(owned(imported).buttons.has('.open-owned-book-btn'));
  const group = owned({ isContainer: true, children: [online, imported] });
  assert.match(group.body.html, /In-app story/);
  assert.doesNotMatch(group.body.html, /Source edition/);
});

test('signed-in players can add a public book and then open it in the mobile reader', async () => {
  const d = dialog({ loggedIn: true });
  assert.equal(d.buttons.has('.login-to-add-book-btn'), false);
  await d.buttons.get('.add-public-book-btn').click();
  assert.deepEqual(d.events, ['library', 'membership'], 'library additions only reconcile ownership, never rebuild the cover grid');
  assert.equal(d.requests.length, 1);
  assert.equal(d.requests[0].url, '/api/books/42/add');
  assert.equal(d.requests[0].options.method, 'POST');
  assert.equal(d.buttons.has('.add-public-book-btn'), false);
  await d.buttons.get('.open-owned-book-btn').click({ preventDefault() {}, stopPropagation() {} });
  assert.equal(d.window.location.href, '/mobile?book=42');
});

test('owned books keep desktop navigation and anthologies open through their children', async () => {
  const d = dialog({ loggedIn: true, owned: true, mobile: false });
  await d.buttons.get('.open-owned-book-btn').click({ preventDefault() {}, stopPropagation() {} });
  assert.deepEqual(d.events, ['close', 42]);
  const anthology = dialog({ loggedIn: true, owned: true, meta: { isContainer: true } });
  assert.equal(anthology.buttons.has('.open-owned-book-btn'), false);
  assert.equal(anthology.buttons.has('.add-public-book-btn'), false);
});

test('private metadata does not offer guests a library action', () => {
  const d = dialog({ meta: { isPublic: false } });
  assert.equal(d.buttons.has('.login-to-add-book-btn'), false);
  assert.equal(d.buttons.has('.add-public-book-btn'), false);
});

test('anthology child inherits missing display metadata without copying it into edit fields', async () => {
  const d = dialog({loggedIn: true, admin: true, meta: {parentId: 7, parentName: 'Anthology',
    parentCoverUrl: '/covers/anthology.jpg', parentDescription: 'Anthology description'}});
  assert.match(d.body.html, /src="\/cover-thumbs\/anthology\.jpg"/);
  assert.match(d.body.html, /book-modal-description" dir="auto">Anthology description/);
  await d.buttons.get('.catalog-admin-edit-btn').click();
  assert.equal(d.editOptions.initialDescription, '');
  assert.equal(d.editOptions.initialCoverUrl, null);
  const own = dialog({meta: {coverUrl: '/covers/own.jpg', description: 'Own description',
    parentCoverUrl: '/covers/anthology.jpg', parentDescription: 'Anthology description'}});
  assert.match(own.body.html, /src="\/cover-thumbs\/own\.jpg"/);
  assert.match(own.body.html, /book-modal-description" dir="auto">Own description/);
  assert.doesNotMatch(own.body.html, /anthology.jpg|Anthology description/);
});

test('authors visibly show pooled book vote counts individually, not only in a tooltip', () => {
  const d = dialog({ meta: { authors: 'First Author, Second Author, Unrated Author', voteCount: 3,
    authorRatings: [
      { name: 'First Author', avgRating: 4, voteCount: 17 },
      { name: 'Second Author', avgRating: 3.5, voteCount: 1 },
      { name: 'Unrated Author', avgRating: null, voteCount: 0 },
    ] } });
  assert.match(d.body.html, /book-modal-author-rating">★4\.0<span class="star-votes"> \(17 votes\)<\/span>/);
  assert.match(d.body.html, /book-modal-author-rating">★3\.5<span class="star-votes"> \(1 vote\)<\/span>/);
  assert.equal((d.body.html.match(/class="book-modal-author-rating"/g) || []).length, 2);
  assert.doesNotMatch(d.body.html, /\(0 votes\)|NaN|data-tooltip="17 votes"/);
});

test('only authors with verified portraits receive a lazy themed portrait tooltip', () => {
  const d = dialog({ meta: { authors: 'First Author, Second Author', authorRatings: [
    { name: 'First Author', portraitUrl: '/author-portraits/first.jpg', avgRating: null, voteCount: 0 },
    { name: 'Second Author', avgRating: null, voteCount: 0 },
  ] } });
  assert.match(d.body.html, /data-author-portrait="\/author-portraits\/first\.jpg"[^>]*>First Author<\/button>/);
  assert.match(d.body.html, /data-author-filter="Second Author"[ >][^>]*>Second Author<\/button>/);
  assert.doesNotMatch(d.body.html, /<img[^>]*author-portraits/);
});

test('anthology children show their own reading availability, even without covers', () => {
  const d = dialog({ meta: { isContainer: true, hasLiveReading: true, children: [
    { id: 101, name: 'Readable child', total_sections: 215, hasLiveReading: true },
    { id: 424, name: 'Unavailable child', hasLiveReading: false },
  ] } });
  const rows = [...d.body.html.matchAll(/<button class="book-modal-child-row"[^>]*>([\s\S]*?)<\/button>/g)];
  assert.equal(rows.length, 2);
  assert.match(rows[0][1], /reading-badge/);
  assert.doesNotMatch(rows[1][1], /reading-badge/);
});

test('cover-panel Edit Book reloads and saves the highest section independently of the total', async () => {
  const d = dialog({ loggedIn: true, admin: true, meta: { totalSections: 420, maxSectionNumber: 1003 } });
  d.buttons.get('.catalog-admin-edit-btn').click();
  assert.equal(d.editOptions.initialSections, 420);
  assert.equal(d.editOptions.initialMaxSectionNumber, 1003);
  await d.editOptions.onSave('Sparse book', 420, '', '', '', null, null, null, null, true, null, null, false, null, null, 1100);
  const payload = JSON.parse(d.requests[0].options.body);
  assert.equal(payload.total_sections, 420);
  assert.equal(payload.max_section_number, 1100);
  assert.deepEqual(d.events, ['library', 'refresh']);
  const legacy = dialog({ loggedIn: true, admin: true, meta: { totalSections: 420 } });
  legacy.buttons.get('.catalog-admin-edit-btn').click();
  assert.equal(legacy.editOptions.initialMaxSectionNumber, 420, 'legacy blank defaults to total sections');
});

test('catalog anthology save reports a server rejection without refreshing the dialog', async () => {
  const d = dialog({ loggedIn: true, admin: true, ok: false, meta: { isContainer: true } });
  d.buttons.get('.catalog-admin-edit-btn').click();
  await assert.rejects(d.editOptions.onSave('Anthology', '', '', '', null, null, null, true, '', ''), /Save rejected/);
  assert.deepEqual(d.events, []);
});

test('public anthology info refreshes immediately after saving metadata', async () => {
  const d = dialog({ loggedIn: true, admin: true, meta: { isContainer: true } });
  d.buttons.get('.catalog-admin-edit-btn').click();
  await d.editOptions.onSave('Renamed anthology', '', '', '', null, null, null, true, '', '');
  assert.deepEqual(d.events, ['library', 'refresh']);
  assert.equal(JSON.parse(d.requests[0].options.body).name, 'Renamed anthology');
});

test('a completed book or anthology save cannot replace another open public dialog', async () => {
  for (const isContainer of [false, true]) {
    const d = dialog({ loggedIn: true, admin: true, meta: { isContainer } });
    d.buttons.get('.catalog-admin-edit-btn').click();
    d.buttons.clear();
    if (isContainer) await d.editOptions.onSave('Renamed anthology', '', '', '', null, null, null, true, '', '');
    else await d.editOptions.onSave('Renamed book', 100, '', '', '', null, null, null, null, true, null, null, false, null, null, 100);
    assert.deepEqual(d.events, ['library'], 'refresh the library even when the original info dialog has closed');
  }
});
