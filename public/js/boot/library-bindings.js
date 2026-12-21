import { t } from '../i18n.js';
import { bootState } from './state.js';
import { state, getToken, clearToken, clearUsername, apiFetch, currentBookId, mappedCountFor, discoveredSectionsFor } from '../core/state.js';
import { render, setDiscoverableLimit } from '../play.js';
import { openEditBookModal, closeEditBookModal, maxSectionInUse } from '../edit-book.js';
import { clearBooksCache, _applySavedBookResponse } from '../books.js';
import { clearLibraryCache } from '../books/library-cache.js';
import { getCurrentBookCover, _updateSidebarBookInfo } from '../play/bg.js';
import { showLogin, showBooks } from './screens.js';
import { initLibraryCurrencyLayout } from './library-currencies.js';
import { loadFeed } from '../feed.js';

export function initLibraryBindings() {
  initLibraryCurrencyLayout();
  function showGuest() {
    clearBooksCache();
    void clearLibraryCache();
    bootState._isAdmin = false;
    bootState._canSeeAppXp = false;
    showLogin();
  }
  window.addEventListener('storage', event => {
    if (!getToken() && (event.key === null || (event.key === 'gamebook_auth_token' && event.oldValue))) showGuest();
  });
  window.addEventListener('auth-expired', showGuest);
  // ── Books screen ──────────────────────────────────────────────────
  document.getElementById('logout-btn').addEventListener('click', () => {
    apiFetch('/api/logout', { method: 'POST' }).catch(() => {});
    clearToken();
    clearUsername();
    showGuest();
  });

  // ── Main screen ───────────────────────────────────────────────────
  document.getElementById('back-to-books-btn').addEventListener('click', showBooks);

  document.getElementById('edit-book-btn').addEventListener('click', () => {
    const minMax   = maxSectionInUse();
    // Compare the HUD's mapped/discovered counts, not graph keys versus run paths.
    const mapped    = mappedCountFor(state.graph, state.uncountedSections);
    const discCount = discoveredSectionsFor(state.graph, state.playthroughs, state.startSection, state.uncountedSections).size;
    const min = Math.max(5, discCount);
    const hitWall   = mapped > 0 && mapped === discCount && mapped < state.totalSections;
    openEditBookModal({
      bookId:                      currentBookId,
      initialName:                 state.bookName,
      initialSections:             state.totalSections,
      initialMaxSectionNumber:     state.maxSectionNumber,
      minMaxSectionNumber:         minMax,
      initialIsbn:                 bootState._currentBook.isbn        || '',
      initialIssn:                 bootState._currentBook.issn        || '',
      initialAsin:                 bootState._currentBook.asin        || '',
      initialCoverUrl:             getCurrentBookCover()  || null,
      initialPdfPath:              bootState._currentBook.pdfPath     || null,
      initialPages:                bootState._currentBook.pages       ? String(bootState._currentBook.pages) : '',
      initialAuthors:              bootState._currentBook.authors     || '',
      initialLanguage: bootState._currentBook.language,
      initialDescription:          bootState._currentBook.description || '',
      initialDiscoverableSections: bootState._currentBook.discoverableSections,
      showDiscoverableSections:    hitWall,
      discoverableHint:            discCount,
      minSections:                 min,
      initialIsPublic:             bootState._currentBook.isPublic,
      initialSeriesName:           bootState._currentBook.seriesName  || '',
      initialSeriesNumber:         bootState._currentBook.seriesNumber || '',
      initialIsContainer:          bootState._currentBook.isContainer,
      initialParentBookId:         bootState._currentBook.parentBookId,
      initialBookOrder:            bootState._currentBook.bookOrder,
      onSave: async (name, sections, isbn, issn, asin, pages, authors, description, discoverableSections, isPublic, seriesName, seriesNumber, isContainer, parentId, bookOrder, maxSectionNumber, language) => {
        const res = await apiFetch(`/api/books/${currentBookId}`, {
          method: 'PATCH',
          body:   JSON.stringify({ name, total_sections: isContainer ? 0 : sections, max_section_number: maxSectionNumber, isbn: isbn || null, issn: issn || null, asin: asin || null, pages: pages || null, authors: authors || null, description: description || null, language, discoverable_sections: discoverableSections ?? null, is_public: isPublic, series_name: seriesName || null, series_number: seriesNumber || null, is_container: isContainer ? 1 : 0, parent_book_id: parentId || null, book_order: bookOrder ?? null }),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || t('err.save'));
        await _applySavedBookResponse(res);
        bootState._currentBook.isbn                 = isbn        || null;
        bootState._currentBook.issn                 = issn        || null;
        bootState._currentBook.asin                 = asin        || null;
        bootState._currentBook.pages                = pages       || null;
        bootState._currentBook.authors              = authors     || null;
        bootState._currentBook.description          = description || null;
        bootState._currentBook.language             = language;
        bootState._currentBook.isPublic             = !!isPublic;
        bootState._currentBook.discoverableSections = discoverableSections ?? null;
        setDiscoverableLimit(discoverableSections ?? null);
        bootState._currentBook.seriesName           = seriesName  || null;
        bootState._currentBook.seriesNumber         = seriesNumber || null;
        bootState._currentBook.isContainer          = !!isContainer;
        bootState._currentBook.parentBookId         = parentId    || null;
        bootState._currentBook.bookOrder            = bookOrder   ?? null;
        state.maxSectionNumber = maxSectionNumber;
        state.bookName      = name;
        state.totalSections = isContainer ? state.totalSections : sections;
        _updateSidebarBookInfo();

        render();
        await loadFeed();
      },
    });
  });

  document.getElementById('edit-book-modal-overlay').addEventListener('click', e => {
    if (e.target === e.currentTarget && bootState._mousedownOnOverlay === e.currentTarget) closeEditBookModal();
  });

}
