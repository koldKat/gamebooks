import { coverThumbnailUrl } from './thumbnail.js';
import { _syncCoverLibraryMembership } from './grid.js';
import { openCoverActivity, openSeriesActivity } from './activity.js';
import { childBookRowDetails, publicBookTags } from './badges.js';
import { coversState } from './state.js';
import { getToken, apiFetch } from '../core/state.js';
import { escapeHtml } from '../core/util.js';
import { t } from '../i18n.js';
import { publicEntryLinks, handlePublicEntryClick } from './helpers.js';

export function renderSeriesActivity(data) {
  const backBtn = document.getElementById('pub-back-btn');
  document.getElementById('pub-modal-title').innerHTML =
    escapeHtml(data.name) + ` <span class="feed-series-tag">${t('stats.series')}</span>` + publicBookTags({ ...data, isSeries: true });
  const body = document.getElementById('pub-modal-body');
  body.style.padding  = '';
  body.style.overflow = '';

  const userLoggedIn  = !!getToken();
  const userHasSeries = userLoggedIn && coversState._hooks.getCachedAllSeries?.()?.some(s => s.id === data.id);

  const coverBooks = data.books.filter(book => book.coverUrl);
  const coverCount = Math.min(4, coverBooks.length);
  for (let i = 0; i < coverCount; i++) {
    const pick = i + Math.floor(Math.random() * (coverBooks.length - i));
    [coverBooks[i], coverBooks[pick]] = [coverBooks[pick], coverBooks[i]];
  }
  let html = coverCount ? '<div class="series-modal-covers">' + coverBooks.slice(0, coverCount).map(book =>
    `<img class="book-modal-cover" src="${escapeHtml(coverThumbnailUrl(book.coverUrl))}" alt="${escapeHtml(book.name)}" decoding="async">`
  ).join('') + '</div>' : '';
  html += '<div class="book-modal-header series-modal-header"><div class="book-modal-meta">';
  if (data.description) html += `<div class="book-modal-description" dir="auto">${escapeHtml(data.description)}</div>`;
  const anthologyCount = data.books.filter(book => book.isContainer).length;
  const bookCount = data.books.length - anthologyCount;
  const counts = [];
  if (bookCount || !anthologyCount) counts.push(`${bookCount.toLocaleString('en-US')} ${bookCount === 1 ? 'book' : 'books'}`);
  if (anthologyCount) counts.push(`${anthologyCount.toLocaleString('en-US')} ${t(anthologyCount === 1 ? 'feed.noun.anthology' : 'feed.noun.anthologies')}`);
  html += `<div class="book-modal-sections">${counts.join(' · ')} in series</div>`;
  html += `<div class="star-rating" id="series-star-widget" data-series-id="${data.id}">`;
  if (!userLoggedIn || userHasSeries) {
    html += coversState._hooks.starsHtml?.(userLoggedIn ? null : (data.avgRating ?? null)) ?? '';
  }
  html += `<span class="star-label">${coversState._hooks.starLabelHtml?.(data.avgRating ?? null, data.voteCount ?? 0, 'series') ?? ''}</span>`;
  html += `</div>`;
  if (data.isPublic && userLoggedIn && !userHasSeries) {
    html += `<button class="add-to-library-btn" id="add-series-to-lib-btn" data-series-id="${data.id}">${t('covers.add_to_library')}</button>`;
  }
  const isOwner = userLoggedIn && !!data.isOwner;
  const editRole = !isOwner && (coversState._hooks.getIsAdmin?.() ? 'Gamemaster' : data.isPublic && coversState._hooks.getIsModerator?.() ? 'Lorekeeper' : '');
  if (userLoggedIn && (isOwner || editRole)) {
    const editLabel = editRole ? `${editRole} Edit` : t('covers.edit_series');
    html += `<button class="add-to-library-btn" id="edit-public-series-btn"${editRole ? ' style="color:#f5a623;border-color:#92400e"' : ''}>✎ ${escapeHtml(editLabel)}</button>`;
  }
  html += '</div></div>';

  if (data.books.length) {
    html += `<div class="book-modal-children-section"><div class="book-modal-children-header">${t('covers.books_in_series')}</div><div class="book-modal-children-list">`;
    for (const b of data.books) {
      const num = b.seriesNumber ? ` <span class="child-row-num">#${escapeHtml(b.seriesNumber)}</span>` : '';
      const previewAttrs = b.coverUrl ? ` data-cover-preview-url="${escapeHtml(b.coverUrl)}" data-cover-preview-title="${escapeHtml(b.name)}"` : '';
      if (b.isContainer) {
        html += `<div class="book-modal-anthology-row" data-anthology-id="${b.id}">
          <button class="book-modal-child-row anthology-name-btn" data-book-id="${b.id}" data-book-name="${escapeHtml(b.name)}"${previewAttrs}>
            <span class="child-row-name">${escapeHtml(b.name)}${num} <span class="feed-anthology-tag">${t('feed.noun.anthology')}</span></span>
            ${childBookRowDetails(b, b.childCount, b.childCount === 1 ? 'book' : 'books')}
            <span class="child-row-arrow">&#x203a;</span>
          </button>
          ${b.children.length ? `<button class="anthology-toggle-btn" data-anthology-id="${b.id}" aria-expanded="false" aria-label="${t('covers.expand_anthology')}">&#x25b8;</button>` : ''}
        </div>`;
        if (b.children.length) {
          html += `<div class="anthology-children-list" id="anthology-children-${b.id}" style="display:none">`;
          for (const c of b.children) {
            html += `<button class="book-modal-child-row anthology-child-btn" data-book-id="${c.id}" data-book-name="${escapeHtml(c.name)}">
              <span class="child-row-name">${escapeHtml(c.name)}${c.bookOrder != null ? ` <span class="child-row-num">#${escapeHtml(c.bookOrder)}</span>` : ''}</span>
              ${childBookRowDetails(c, c.totalSections, 'sections')}
              <span class="child-row-arrow">&#x203a;</span>
            </button>`;
          }
          html += `</div>`;
        }
      } else {
        html += `<button class="book-modal-child-row" data-book-id="${b.id}" data-book-name="${escapeHtml(b.name)}"${previewAttrs}>
          <span class="child-row-name">${escapeHtml(b.name)}${num}</span>
          ${childBookRowDetails(b, b.totalSections, 'sections')}
          <span class="child-row-arrow">&#x203a;</span>
        </button>`;
      }
    }
    html += '</div></div>';
  } else {
    html += '<p class="pub-empty">No public books in this series yet.</p>';
  }

  body.innerHTML = html;
  publicEntryLinks(body);

  const editSeriesBtn = body.querySelector('#edit-public-series-btn');
  editSeriesBtn?.addEventListener('click', () => {
    coversState._hooks.openEditSeriesModal?.(data.id, data.name, data.description, !!data.isPublic, !!data.isOpenWorld, async name => {
      if (body.querySelector('#edit-public-series-btn') === editSeriesBtn) await openSeriesActivity(data.id, name);
    });
  });

  const addSeriesBtn = body.querySelector('#add-series-to-lib-btn');
  if (addSeriesBtn) {
    addSeriesBtn.addEventListener('click', async () => {
      addSeriesBtn.disabled = true;
      addSeriesBtn.textContent = t('covers.adding');
      try {
        const res = await apiFetch(`/api/series/${data.id}/add?cascade=1`, { method: 'POST' });
        if (res.ok) {
          addSeriesBtn.textContent = t('covers.added_to_library');
          addSeriesBtn.classList.add('add-to-library-done');
          await coversState._hooks.refreshBooksListOnly?.();
          _syncCoverLibraryMembership();
          coversState._hooks.showBooks?.();
        } else {
          addSeriesBtn.disabled = false;
          addSeriesBtn.textContent = t('covers.add_to_library');
        }
      } catch { addSeriesBtn.disabled = false; addSeriesBtn.textContent = t('covers.add_to_library'); }
    });
  }

  body.querySelectorAll('.anthology-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const list = body.querySelector(`#anthology-children-${btn.dataset.anthologyId}`);
      if (!list) return;
      const expanded = list.style.display !== 'none';
      list.style.display = expanded ? 'none' : '';
      btn.setAttribute('aria-expanded', String(!expanded));
      btn.textContent = expanded ? '▸' : '▾';
    });
  });

  body.querySelectorAll('.book-modal-child-row').forEach(btn => {
    btn.addEventListener('click', event => {
      if (!handlePublicEntryClick(event)) return;
      backBtn.style.display = '';
      backBtn.onclick = () => openSeriesActivity(data.id, data.name);
      openCoverActivity(+btn.dataset.bookId, btn.dataset.bookName);
    });
  });

  const ssw = body.querySelector('#series-star-widget');
  if (ssw) {
    let currentRating = null;
    let avgRating     = data.avgRating ?? null;
    let voteCount     = data.voteCount ?? 0;
    let canRate       = false;
    const seriesId    = data.id;

    const updateStars = (hoverVal) => {
      const displayVal = hoverVal !== null ? hoverVal : (userLoggedIn ? currentRating : avgRating);
      ssw.querySelectorAll('.star').forEach(s => {
        const p = +s.dataset.pos;
        s.className = (displayVal !== null && displayVal >= p) ? 'star on'
                    : (displayVal !== null && displayVal >= p - 0.5) ? 'star half'
                    : 'star';
      });
      const lbl = ssw.querySelector('.star-label');
      if (hoverVal !== null) {
        lbl.innerHTML = `<span class="star-avg">${hoverVal % 1 === 0 ? hoverVal.toFixed(1) : hoverVal}</span>`;
      } else {
        lbl.innerHTML = coversState._hooks.starLabelHtml?.(avgRating, voteCount, 'series') ?? '';
      }
    };

    updateStars(null);

    if (userLoggedIn && userHasSeries) {
      apiFetch(`/api/series/${seriesId}/rating`).then(async r => {
        if (!r.ok) return;
        const d = await r.json();
        currentRating = d.rating ?? null;
        avgRating     = d.avgRating ?? null;
        voteCount     = d.voteCount ?? 0;
        canRate       = d.canRate ?? false;
        ssw.dataset.userRating = currentRating ?? '';
        if (!canRate) ssw.dataset.tooltip = t('covers.rate_gate_series');
        updateStars(null);
      }).catch(() => {});

      ssw.querySelectorAll('.star').forEach(star => {
        star.addEventListener('mousemove', e => {
          if (!canRate) return;
          const left = e.offsetX < star.offsetWidth / 2;
          updateStars(+star.dataset.pos - (left ? 0.5 : 0));
        });
        star.addEventListener('click', async e => {
          if (!canRate) { coversState._hooks.flashRatingGate?.(ssw, 'Complete all books in the series first'); return; }
          const left      = e.offsetX < star.offsetWidth / 2;
          const newRating = +star.dataset.pos - (left ? 0.5 : 0);
          const toSave    = newRating === currentRating ? null : newRating;
          const prevRating = currentRating;
          currentRating = toSave;
          ssw.dataset.userRating = toSave ?? '';
          updateStars(null);
          try {
            const res = await apiFetch(`/api/series/${seriesId}/rating`, {
              method: 'PATCH', body: JSON.stringify({ rating: toSave }),
            });
            if (res.ok) {
              const d = await res.json();
              avgRating = d.avgRating ?? null;
              voteCount = d.voteCount ?? 0;
              updateStars(null);
            } else {
              currentRating = prevRating;
              ssw.dataset.userRating = prevRating ?? '';
              updateStars(null);
            }
          } catch {
            currentRating = prevRating;
            ssw.dataset.userRating = prevRating ?? '';
            updateStars(null);
          }
        });
      });
      ssw.addEventListener('mouseleave', () => updateStars(null));
    }
  }
}
