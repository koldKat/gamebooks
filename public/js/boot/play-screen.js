import { resolveIsModerator } from '../account/user.js';
import { ensureGraphLibrary } from '../core/graph-library.js';
import { bootState } from './state.js';
import { state, setViewingPt, loadState, isValidSecId, currentPlaythrough, currentSection } from '../core/state.js';
import { network, initGraph, destroyNetwork, canReach, setGraphOpenWorld } from '../graph.js';
import { render, maxFastTravels, setDiscoverableLimit, showAlert } from '../play.js';
import { t } from '../i18n.js';
import { setCharSheetVisible } from '../play/charsheet.js';
import { setInventoryVisible } from '../inventory.js';
import { setEquipmentVisible } from '../equipment.js';
import { hideNotesUI, loadNotesForBook } from '../play/notes.js';
import { connectPartySSE, disconnectPartySSE } from '../play/party.js';
import { _adminPdfHref } from '../edit-book.js';
import { showBattleSimForBook } from '../battlesim/loader.js';
import { setLiveReadVisible, previewSection } from '../reading/liveread.js';
import { loadCovers, _showCachedCoversPanel, _stopLandingCoverRotation } from '../covers.js';
import { getCachedBooks, getCachedAllSeries } from '../books.js';
import { setupOpenWorldForBook, _syncSeriesRuns, _computeCrossBookReachability, _focusNodeAfterLoad, clearOpenWorldState, getOwCrossBookRoute } from '../play/open-world.js';
import { _positionRewardLayer } from '../progression/rewards.js';
import { setCurrentBookCover, resetBgState, hideCtxMenu, _updateSidebarBookInfo, _hideBgCtxMenu, _positionMenu, _showBgCtxMenu, _updateColorSwatches } from '../play/bg.js';
import { _loadingGraphSvg, _refreshInvDisplay, setDiceRollerVisible, setGuideVisible, _isMobile, _revealLanding } from './helpers.js';
import { _pushNav, _lockView } from './navigation.js';
import { showBooks } from './landing.js';
import { captureLibraryScroll } from './library-scroll.js';
import { setTutorialPreviewVisible } from './video.js';

export async function showMain(bookId, ...bookDetails) {
  try {
    return await openPlayScreen(bookId, ...bookDetails);
  } catch (error) {
    console.error('Could not open play area for book', bookId, error);
    document.querySelector('#graph-container .graph-loading')?.remove();
    document.querySelector('#sidebar .sidebar-loading')?.remove();
    _lockView(null);
    const booksReady = showBooks();
    showAlert(t('graph.load_failed'));
    await booksReady;
    return false;
  }
}

async function openPlayScreen(bookId, isbn = null, issn = null, asin = null, cover = null, pdfPath = null, pages = null, authors = null, description = null, discoverableSections = null, isPublic = false, isCreator = true, seriesName = null, seriesNumber = null, isContainer = false, parentBookId = null, bookOrder = null) {
  if (_isMobile()) { showBooks(); return false; }
  // Portals switch books directly, without hiding the play screen first.
  // Invalidate the old notebook even when the destination has notes unpinned.
  hideNotesUI();
  _lockView('book', 1500);
  document.body.classList.remove('promo-active');
  setTutorialPreviewVisible(false);
  captureLibraryScroll();
  document.getElementById('landing-wrapper').style.display = 'none';
  // Hide the sibling landing background layers and stop rotation while playing.
  _stopLandingCoverRotation();
  ['landing-bg-a', 'landing-bg-b', 'landing-bg-dim'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.visibility = 'hidden';
  });
  window._syncScrollTopBtns?.();
  document.getElementById('main-screen').style.display     = 'flex';
  document.getElementById('legend').style.display          = 'flex';
  document.getElementById('feed-toggle').style.display     = 'none';
  _positionRewardLayer();
  document.getElementById('covers-panel').classList.remove('active');
  document.getElementById('covers-toggle').classList.remove('visible');
  document.getElementById('right-toggle').classList.remove('visible');
  document.getElementById('sidebar-toggle').classList.add('visible');

  _pushNav('book/' + bookId, { view: 'book', bookId });

  bootState._currentBook.isbn                 = isbn;
  bootState._currentBook.issn                 = issn;
  bootState._currentBook.asin                 = asin;
  setCurrentBookCover(cover);
  const _bk = getCachedBooks()?.find(b => b.id === bookId);
  resetBgState(!!(_bk?.bgHidden), _bk?.bgPosY ?? 50);
  bootState._currentBook.pdfPath              = pdfPath;
  bootState._currentBook.pages                = pages;
  bootState._currentBook.authors              = authors;
  bootState._currentBook.description          = description;
  bootState._currentBook.language             = _bk?.language ?? null;
  bootState._currentBook.discoverableSections = discoverableSections;
  setDiscoverableLimit(discoverableSections);
  bootState._currentBook.isPublic             = !!isPublic;
  bootState._currentBook.seriesName           = seriesName || null;
  bootState._currentBook.seriesNumber         = seriesNumber || null;
  bootState._currentBook.isContainer          = !!isContainer;
  bootState._currentBook.parentBookId         = parentBookId || null;
  bootState._currentBook.bookOrder            = bookOrder ?? null;
  { const bk = (getCachedBooks() || []).find(b => b.id === bookId);
    bootState._currentBook.seriesId   = bk?.series_id ?? null;
    const sr = bootState._currentBook.seriesId && Array.isArray(getCachedAllSeries())
      ? getCachedAllSeries().find(s => s.id === bootState._currentBook.seriesId) : null;
    bootState._currentBook.isOpenWorld = !!(sr?.is_open_world);
    setupOpenWorldForBook(bookId, bootState._currentBook.seriesId, bootState._currentBook.isOpenWorld);
  }
  const editBookBtn = document.getElementById('edit-book-btn');
  editBookBtn.style.display = (bootState._isAdmin || isCreator || (resolveIsModerator() && isPublic)) ? '' : 'none';
  const editRole = !isCreator && (bootState._isAdmin ? 'Gamemaster' : resolveIsModerator() && isPublic ? 'Lorekeeper' : '');
  editBookBtn.classList.toggle('admin-override', !!editRole);
  if (editRole) editBookBtn.dataset.tooltip = `${editRole} edit`;
  else delete editBookBtn.dataset.tooltip;
  const pdfDlBtn = document.getElementById('pdf-download-btn');
  if (pdfDlBtn) {
    const showPdfBtn = bootState._hasPdfAccess && !!pdfPath && !parentBookId;
    pdfDlBtn.style.display = showPdfBtn ? '' : 'none';
    if (showPdfBtn) pdfDlBtn.href = _adminPdfHref(pdfPath);
  }
  setViewingPt(null);
  // Show loading placeholders until graph initialization and sidebar rendering replace them.
  const _graphContainerEl = document.getElementById('graph-container');
  if (_graphContainerEl) {
    _graphContainerEl.innerHTML = `<div class="graph-loading">${_loadingGraphSvg()}<span>${t('graph.loading')}</span></div>`;
  }
  const _sidebarEl = document.getElementById('sidebar');
  if (_sidebarEl) {
    _sidebarEl.querySelector('.sidebar-loading')?.remove();
    _sidebarEl.insertAdjacentHTML('beforeend', `<div class="sidebar-loading">${_loadingGraphSvg()}<span>${t('graph.loading')}</span></div>`);
  }
  // Stop old graph timers/streams before replacing the singleton. Never initialize
  // a writable empty canvas when loading saved progress fails.
  disconnectPartySSE();
  destroyNetwork();
  const loadController = new AbortController();
  const timeout = setTimeout(() => loadController.abort(), 15000);
  try {
    await Promise.all([loadState(bookId, { signal: loadController.signal }), ensureGraphLibrary()]);
  } finally {
    clearTimeout(timeout);
    loadController.abort();
  }
  if (bootState._currentBook.isOpenWorld && bootState._currentBook.seriesId) {
    const seriesRuns = await _syncSeriesRuns(bootState._currentBook.seriesId);
    await _computeCrossBookReachability(seriesRuns, bookId);
  } else {
    clearOpenWorldState();
  }

  destroyNetwork();
  setGraphOpenWorld(bootState._currentBook.isOpenWorld, bootState._currentBook.isOpenWorld ? (getCachedBooks() || []).filter(b => b.series_id === bootState._currentBook.seriesId).map(b => ({ id: b.id, name: b.name })) : []); // must be after destroyNetwork
  initGraph();
  network.on('oncontext', params => {
    params.event.preventDefault();
    const nodeId = network.getNodeAt(params.pointer.DOM);
    if (nodeId === undefined) {
      hideCtxMenu();
      bootState.ctxCanvasPos = network.DOMtoCanvas(params.pointer.DOM);
      _showBgCtxMenu(params.event.clientX, params.event.clientY);
      return;
    }
    _hideBgCtxMenu();
    bootState.ctxNodeId = nodeId;
    const pt     = currentPlaythrough();
    const ftLeft = pt ? (maxFastTravels() - (pt.fastTravelsUsed || 0)) : 0;
    const hasRuns = state.playthroughs.length > 0;
    const hasActiveRun = !!pt && !pt.completed;
    const curSec = currentSection();
    const isPlaceholder = !curSec;
    const crossBookReachable = bootState._currentBook.isOpenWorld && isPlaceholder && !!getOwCrossBookRoute()?.has(nodeId);
    const showJump = pt && !pt.completed && ftLeft > 0 && !!state.graph[nodeId] &&
      (canReach(curSec, nodeId) || crossBookReachable);
    const isStartNode = nodeId === (isValidSecId(state.startSection) ? state.startSection : 1);
    document.getElementById('ctx-start-node-btn').style.display = ((bootState._isAdmin || !hasRuns) && isStartNode) ? '' : 'none';
    document.getElementById('ctx-edit-btn').style.display       = hasActiveRun ? '' : 'none';
    document.getElementById('ctx-note-btn').style.display       = hasRuns ? '' : 'none';
    document.getElementById('ctx-battle-btn').style.display     = hasRuns ? '' : 'none';
    document.getElementById('ctx-delete-btn').style.display     = (hasActiveRun && !isStartNode) ? '' : 'none';
    document.getElementById('ctx-jump-wrap').style.display      = showJump ? '' : 'none';
    document.querySelectorAll('#node-ctx-menu .ctx-submenu-wrap:not(#ctx-jump-wrap)').forEach(w => w.style.display = hasRuns ? '' : 'none');
    const ctxPortalBtn = document.getElementById('ctx-portal-btn');
    if (ctxPortalBtn) ctxPortalBtn.style.display = bootState._currentBook.isOpenWorld ? '' : 'none';
    _updateColorSwatches(nodeId);
    _positionMenu(document.getElementById('node-ctx-menu'), params.event.clientX, params.event.clientY);
  });

  // Preview only node clicks; the reader itself rejects unmapped sections.
  network.on('click', params => {
    if (params.nodes.length !== 1) return;
    previewSection(params.nodes[0]);
  });

  // Restore viewing run across F5
  const _savedVw = parseInt(localStorage.getItem(`vw_${bookId}`) ?? '', 10);
  if (!isNaN(_savedVw) && _savedVw >= 0 && state.playthroughs[_savedVw]?.completed) {
    setViewingPt(state.playthroughs[_savedVw]);
  } else if (!currentPlaythrough() && state.playthroughs.length > 0) {
    // With no active/selected run, show the most recent completed run's saved panels.
    const completedRuns = state.playthroughs.filter(p => p.completed);
    if (completedRuns.length) {
      const latest = completedRuns.reduce((a, b) =>
        (b.completedAt || b.startedAt || 0) > (a.completedAt || a.startedAt || 0) ? b : a);
      setViewingPt(latest);
    }
  }
  render();
  _updateSidebarBookInfo();
  document.querySelector('#sidebar .sidebar-loading')?.remove();
  const _openSec = currentSection();
  _focusNodeAfterLoad(_openSec);
  setCharSheetVisible(true);
  setInventoryVisible(true);
  _refreshInvDisplay();
  setEquipmentVisible(true);
  // Use server-provided reading availability; no extra account check is needed.
  setLiveReadVisible(!!_bk?.hasLiveReading);
  setDiceRollerVisible(true);
  setGuideVisible(true);
  connectPartySSE(bookId);
  // The graph and reader are ready even while these optional panels load.
  void showBattleSimForBook(bookId).catch(error => console.warn('Could not show battle simulator', bookId, error));
  if (state.notesPinned) {
    void loadNotesForBook(bookId).catch(error => console.warn('Could not show notebook', bookId, error));
  }
  return true;
}
