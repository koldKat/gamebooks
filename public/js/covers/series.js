import { _sortedByName, _shuffle, _hasCyrillic } from './helpers.js';
import { combinedReadingBadge } from './badges.js';

export function _buildSeriesCoverEntries(seriesList = [], booksList = []) {
  const bySeries = new Map();
  for (const b of booksList) {
    const sid = b.seriesId ?? b.series_id ?? null;
    if (!sid) continue;
    if (!bySeries.has(sid)) bySeries.set(sid, []);
    bySeries.get(sid).push(b);
  }
  return _sortedByName(
    seriesList.map(series => {
      const seriesBooks = bySeries.get(series.id) || [];
      const withCovers = seriesBooks.filter(b => b.coverUrl);
      const shuffled = _shuffle(withCovers);
      const coverBooks = shuffled.slice(0, 4);
      const nonCyrillicCoverSources = coverBooks.some(book => _hasCyrillic(book.name))
        ? shuffled.filter(book => !_hasCyrillic(book.name)).slice(0, 4).map(book => book.coverUrl)
        : null;
      const readers = seriesBooks.filter(book => book.hasLiveReading);
      return {
        id: `series_${series.id}`,
        entityId: series.id,
        type: 'series',
        isSeries: true,
        is_adaptation: series.is_adaptation,
        isContainer: false,
        isOpenWorld: !!series.is_open_world,
        hasLiveReading: readers.length > 0,
        restrictedReadingBadge: combinedReadingBadge(readers),
        name: series.name,
        description: series.description || null,
        createdAt: Math.max(series.createdAt || 0, ...seriesBooks.map(b => b.createdAt || 0)),
        authors: null,
        seriesName: series.name,
        childNames: seriesBooks.map(b => b.name),
        bookIds: seriesBooks.map(b => b.id),
        coverSources: coverBooks.map(b => b.coverUrl).filter(Boolean),
        nonCyrillicCoverSources,
        bookCount: series.book_count ?? seriesBooks.length,
        totalSections: series.total_sections ?? seriesBooks.reduce((s, b) => s + (b.totalSections || 0), 0),
        libraryCount: series.library_count ?? 0,
      };
    })
  );
}
