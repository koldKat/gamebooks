// Shared library data and preferences. No DOM access or feature imports.
export const booksState = {
  _hooks: {},
  _cachedBooks: null,
  _cachedAllSeries: null,
  _cachedStashes: null,
  _activeSeriesRuns: [],
  _booksDataFresh: false,
  _booksRevealedAt: 0,
  _bookExpandedPrefs: {},
  _seriesExpandedPrefs: {},
  _stashExpandedPrefs: {},
  _currentUserId: null,
  _invalidateAutocompleteCaches: () => {},
  _booksListFingerprint: null,
  renderBooksList: null,
};
