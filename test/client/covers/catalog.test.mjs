import { test } from 'node:test';
import assert from 'node:assert/strict';

test('shared catalog filters and background preferences retain their behavior', async () => {
  const saved = Object.fromEntries(['window', 'localStorage', 'document', 'fetch'].map(key => [key, globalThis[key]]));
  const storage = new Map([['gamebook_auth_token', 'test']]);
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
  };
  globalThis.window = { innerWidth: 1280, matchMedia: () => ({ matches: false }) };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ bookIds: [], seriesIds: [], coverUrls: [] }) });
  try {
    const { loadNsfwCatalog } = await import('../../../public/js/content/nsfw.js');
    await loadNsfwCatalog();
    const { coversState } = await import('../../../public/js/covers/state.js');
    const { _visibleCoverItems, _sortCoverItems, _sortedAllBooks, _setCoverFavoritesFromPrefs } = await import('../../../public/js/covers/filters.js');
    const { _landingCoverPool, _effectiveLandingCoverSource, _persistLandingCoverPos } = await import('../../../public/js/covers/background.js');
    const prefs = [];
    let libraryReads = 0;
    let ownedBooks = [
      { id: 1, name: 'Owned', language: 'en', cover_path: 'owned.jpg', is_public: 1 },
      { id: 2, name: 'Duplicate cover', language: 'en', cover_path: 'owned.jpg', is_public: 1 },
      { id: 3, name: 'No cover', language: 'en', is_public: 1 },
      { id: 8, name: 'Книга', language: 'bg', cover_path: 'cyrillic.jpg', is_public: 1 },
    ];
    coversState._hooks = {
      getCachedBooks: () => {
        libraryReads++;
        return ownedBooks;
      },
      savePrefs: p => prefs.push(p),
    };
    coversState._allBooks = [
      { id: 1, name: 'Book 10', language: 'en', coverUrl: '/covers/1.jpg', hasLiveReading: true, totalSections: 20 },
      { id: 4, name: 'Book 2', language: 'en', coverUrl: '/covers/4.jpg', hasLiveReading: false, totalSections: 40 },
      { id: 5, name: 'Мега', language: 'bg', coverUrl: '/covers/5.jpg', isContainer: true, hasLiveReading: true },
      { id: 6, name: 'Coverless book', language: 'en', hasLiveReading: true, totalSections: 100 },
      { id: 7, name: 'Coverless anthology', language: 'en', coverUrl: '  ', isContainer: true },
    ];
    coversState._allSeriesCovers = [{
      id: 'series_10', entityId: 10, name: 'Series', language: 'en', isSeries: true, bookIds: [1, 4], hasLiveReading: true,
    }];
    coversState._coverDisplayLanguages = ['en', 'bg'];
    coversState._coversSortMode = 'alpha';
    assert.deepEqual(_sortedAllBooks().map(b => b.id), [4, 1, 'series_10', 5]);
    for (const mode of ['all', 'books', 'anthologies', 'favorites']) {
      coversState._coversKindMode = mode;
      _setCoverFavoritesFromPrefs({ favoriteBookIds: [6, 7] });
      assert.ok(!_visibleCoverItems().some(b => b.id === 6 || b.id === 7), `${mode} excludes coverless items`);
    }
    coversState._coversKindMode = 'all';
    coversState._allBooks[2].childIds = [81];
    assert.deepEqual(_visibleCoverItems({ authorBookIds: new Set([1, 81]) }).map(b => b.id), [1, 5],
      'author search includes matching books and containing anthologies, never series covers');
    const searchMatches = [
      { name: 'A book', createdAt: 1 },
      { name: 'Z series', createdAt: 3, isSeries: true },
      { name: 'M book', createdAt: 2 },
    ];
    coversState._coversSortMode = 'latest';
    assert.deepEqual(_sortCoverItems(searchMatches).map(item => item.name), ['Z series', 'M book', 'A book']);
    coversState._coversSortMode = 'oldest';
    assert.deepEqual(_sortCoverItems(searchMatches).map(item => item.name), ['A book', 'M book', 'Z series']);
    for (const sort of ['random', 'latest', 'oldest', 'popular', 'longest', 'shortest', 'za']) {
      coversState._coversSortMode = sort;
      assert.ok(!_sortedAllBooks().some(b => b.id === 6 || b.id === 7), `${sort} excludes coverless items`);
    }
    coversState._coversSortMode = 'alpha';
    coversState._allBooks[3].coverUrl = '/covers/6.jpg';
    assert.ok(_visibleCoverItems().some(b => b.id === 6), 'adding a cover makes the book visible');
    delete coversState._allBooks[3].coverUrl;
    coversState._coverDisplayLanguages = ['en'];
    assert.ok(!_visibleCoverItems().some(b => b.id === 5));
    assert.deepEqual(_visibleCoverItems({ searchLanguages: new Set(['bg']) }).map(b => b.id), [5],
      'an explicit language search can override display languages');
    coversState._coverLanguages = ['bg'];
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [5],
      'the Covers language filter can override display languages');
    coversState._coverLanguages = null;
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [1, 4, 'series_10'],
      'All in the Covers language filter restores the display languages from Settings');
    coversState._coverLanguages = [];
    coversState._coversKindMode = 'favorites';
    _setCoverFavoritesFromPrefs({ favoriteBookIds: ['4', 'invalid'], favoriteSeriesIds: ['10'] });
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [4, 'series_10']);
    coversState._coversKindMode = 'all';
    coversState._coversNotMineOnly = true;
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [4]);
    assert.equal(libraryReads, 1, 'one library read for the whole catalog pass');
    const previousLibrary = ownedBooks;
    ownedBooks = [];
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [1, 4, 'series_10']);
    ownedBooks = previousLibrary;
    coversState._coversNotMineOnly = false;
    coversState._coversLiveReadingOnly = true;
    coversState._coverDisplayLanguages = ['en', 'bg'];
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [1, 5], 'Book available excludes series and includes readable anthologies');
    coversState._coverDisplayLanguages = ['en'];
    coversState._coversLiveReadingOnly = false;
    window.innerWidth = 500;
    const mobileBook = coversState._allBooks[0];
    mobileBook.restrictedReadingBadge = 'external';
    mobileBook.externalOnly = true;
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [], 'online play alone cannot open the mobile reader');
    window.innerWidth = 1280;
    assert.ok(_visibleCoverItems().some(b => b.id === mobileBook.id), 'desktop keeps play online');
    window.innerWidth = 500;
    delete mobileBook.externalOnly;
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [1], 'privileged readers can use an imported white-badge book');
    delete mobileBook.restrictedReadingBadge;
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [1], 'mobile Add Book excludes series with a reader');
    const savedRatings = coversState._coverRatings;
    const authorBookIds = new Set([1, 4]);
    assert.deepEqual(_visibleCoverItems({ authorBookIds }).map(b => b.id), [1], 'mobile author matches require an import');
    coversState._allBooks[0].age_rating = 'nr';
    coversState._allBooks[1].age_rating = 'nr';
    coversState._coverRatings = ['nr'];
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [1], 'NR cannot bypass the mobile import requirement');
    coversState._coverRatings = ['nr', '7+'];
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [1], 'mixed ratings keep the same mobile constraint');
    delete coversState._allBooks[0].age_rating;
    delete coversState._allBooks[1].age_rating;
    coversState._coverRatings = savedRatings;
    const savedFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ bookIds: [1, 4], seriesIds: [], coverUrls: [] }) });
    await loadNsfwCatalog({ force: true });
    coversState._coverRatings = ['nsfw'];
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [1], 'mobile NSFW filter still requires an import');
    coversState._coverRatings = [...savedRatings, 'nsfw'];
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [1], 'adding NSFW to other ratings keeps mobile reader availability');
    coversState._coverRatings = savedRatings;
    assert.deepEqual(_visibleCoverItems({ explicitNsfwSearch: true }).map(b => b.id), [1], 'mobile NSFW search also requires an import');
    window.innerWidth = 1280;
    coversState._coverRatings = ['nsfw'];
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [1, 4], 'desktop NSFW browsing includes catalog-only books');
    coversState._coverRatings = savedRatings;
    globalThis.fetch = savedFetch;
    await loadNsfwCatalog({ force: true });
    coversState._landingCoverSource = 'mine';
    ownedBooks.push({ id: 11, name: 'Private book', language: 'en', cover_path: 'private.jpg', is_public: 0 });
    assert.equal(_effectiveLandingCoverSource(), 'mine');
    assert.deepEqual(_landingCoverPool().map(b => b.coverUrl), ['/covers/owned.jpg']);
    coversState._coverDisplayLanguages = ['en', 'bg'];
    assert.deepEqual(_landingCoverPool().map(b => b.coverUrl), ['/covers/owned.jpg', '/covers/cyrillic.jpg']);
    coversState._coverDisplayLanguages = ['en'];
    coversState._landingBgCurrentKey = 'owned_1';
    coversState._landingBgPosY = 27.34;
    await _persistLandingCoverPos();
    assert.deepEqual(prefs.at(-1), { landingCoverPos: { owned_1: 27.3 } });
    storage.delete('gamebook_auth_token');
    coversState._allCovers = [{ id: 9, name: 'Public', language: 'en', coverUrl: '/covers/public.jpg' }, { id: 10, name: 'Книга', language: 'bg', coverUrl: '/covers/cyrillic.jpg' }];
    assert.equal(_effectiveLandingCoverSource(), 'public');
    assert.deepEqual(_landingCoverPool().map(b => b.coverUrl), ['/covers/public.jpg']);
    coversState._coverDisplayLanguages = ['en', 'bg'];
    assert.deepEqual(_landingCoverPool().map(b => b.coverUrl), ['/covers/public.jpg'], 'guest visibility ignores account preferences');
    coversState._detectedCoverLanguages = ['en', 'bg'];
    assert.deepEqual(_landingCoverPool(), coversState._allCovers);
    window.innerWidth = 500;
    assert.deepEqual(_visibleCoverItems().map(b => b.id), [1, 4, 5, 'series_10'],
      'the mobile guest catalog includes books and series without a reader');
    window.innerWidth = 1280;
    const polish = { id: 8, name: 'Koniec corridy', language: 'pl', coverUrl: '/covers/polish.jpg' };
    const english = { id: 9, name: 'The End of the Bullfight', language: 'en', coverUrl: '/covers/english.jpg' };
    coversState._allSeriesCovers.push({ id: 'series_11', entityId: 11, name: 'NBA - Demony z Tormento',
      isSeries: true, coverCandidates: [polish] });
    assert.ok(!_visibleCoverItems().some(b => b.id === 'series_11'),
      'hiding every candidate cover must not leave a blank series card');
    coversState._detectedCoverLanguages = ['en', 'pl'];
    assert.deepEqual(_visibleCoverItems().find(b => b.id === 'series_11').coverSources, ['/covers/polish.jpg']);
    coversState._detectedCoverLanguages = ['en'];
    coversState._allSeriesCovers.at(-1).coverCandidates.push(english);
    assert.deepEqual(_visibleCoverItems().find(b => b.id === 'series_11').coverSources, ['/covers/english.jpg'],
      'series with eligible covers keep the correct selection');
    coversState._coverLanguages = null;
    assert.deepEqual(_visibleCoverItems().find(b => b.id === 'series_11').coverSources, ['/covers/english.jpg'],
      'All respects the guest language preference when choosing series artwork');
    coversState._coversKindMode = 'series';
    coversState._coverLanguages = ['pl'];
    assert.deepEqual(_visibleCoverItems().map(b => b.id), ['series_11']);
    assert.deepEqual(_visibleCoverItems()[0].coverSources, ['/covers/polish.jpg'],
      'an explicit language selection shows series with matching covers only');
    const languageSearch = _visibleCoverItems({ searchLanguages: new Set(['en']) });
    assert.deepEqual(languageSearch.map(b => b.id), ['series_10', 'series_11']);
    assert.deepEqual(languageSearch[1].coverSources, ['/covers/english.jpg']);
    coversState._coverLanguages = ['bg'];
    assert.deepEqual(_visibleCoverItems(), [], 'series without matching editions are excluded');
    coversState._coverLanguages = null;
    await _persistLandingCoverPos();
    assert.equal(prefs.length, 1, 'logged-out position changes are not saved to an account');
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});
