import { feedHooks as _hooks } from './state.js';
import { escapeHtml } from '../core/util.js';
import { publicName } from '../core/public-name.js';
import { t } from '../i18n.js';
import { renderEntry, _makeEntryHtml } from './entries.js';
import { nsfwTag } from './formatting.js';

export function createDayRenderer() {
  const COLLAPSE_THRESHOLD = 6;

  function entryUserKey(e) {
    if (e.usernames && e.usernames.length > 1) {
      return e.usernames.map(u => u.username).sort().join('\x00');
    }
    return e.username || '';
  }

  function renderGroupLabel(firstEntry, k) {
    if (firstEntry.usernames && firstEntry.usernames.length > 1) {
      const sorted = [...firstEntry.usernames].sort((a, b) => a.username.localeCompare(b.username));
      const parts = sorted.map((u, i) => {
          const dn     = escapeHtml(publicName(_hooks.displayFor?.(u.username) ?? u.username));
          const badges = (_hooks.adminBadge?.(u.username) ?? '') + (_hooks.authorBadge?.(u.username) ?? '') + (_hooks.contributorBadge?.(u.username) ?? '') + (_hooks.moderatorBadge?.(u.username) ?? '') + (_hooks.squireBadge?.(u.username) ?? '');
          const comma  = i < sorted.length - 1 ? ',' : '';
          const av     = u.avatarUrl ? ` data-avatar="${escapeHtml(u.avatarUrl)}"` : '';
          const level  = Number.isFinite(+u.userLevel) ? ` data-user-level="${+u.userLevel}"` : '';
          const userTitle = u.userTitle ? ` data-user-title="${escapeHtml(u.userTitle)}"` : '';
          const pub    = u.userPublicProfile ? ` data-username="${escapeHtml(u.username)}" class="feed-user feed-user-pub"` : ` class="feed-user"`;
          return `<span class="feed-group-name"><span${pub}${av}${level}${userTitle}>${dn}</span>${badges}${comma}</span>`;
        });
      return parts.join(' ');
    }
    const dn     = escapeHtml(publicName(_hooks.displayFor?.(k) ?? k));
    const badges = (_hooks.adminBadge?.(k) ?? '') + (_hooks.authorBadge?.(k) ?? '') + (_hooks.contributorBadge?.(k) ?? '') + (_hooks.moderatorBadge?.(k) ?? '') + (_hooks.squireBadge?.(k) ?? '');
    const av     = firstEntry.avatarUrl ? ` data-avatar="${escapeHtml(firstEntry.avatarUrl)}"` : '';
    const level  = Number.isFinite(+firstEntry.userLevel) ? ` data-user-level="${+firstEntry.userLevel}"` : '';
    const userTitle = firstEntry.userTitle ? ` data-user-title="${escapeHtml(firstEntry.userTitle)}"` : '';
    const pub    = firstEntry.userPublicProfile ? ` data-username="${escapeHtml(k)}" class="feed-user feed-user-pub"` : ` class="feed-user"`;
    return `<span class="feed-group-name"><span${pub}${av}${level}${userTitle}>${dn}</span>${badges}</span>`;
  }

  let dayIndex   = 0;

  const JOIN_COLLAPSE_THRESHOLD = 5;

  function renderDayItems(items, dayKey) {
    const thisDayIndex = dayKey ?? dayIndex++;
    const groupId = key => 'feed-collapse-' + encodeURIComponent(thisDayIndex + ':' + key);
    // Keep one-time book, series, and anthology achievements outside ordinary action groups.
    const skipTypes = new Set(['level_up', 'job_level_up', 'user_joined', 'book_rated', 'series_rated', 'book_created', 'series_created', 'all_visited', 'all_discovered', 'first_win', 'first_loss', 'first_battle_death', 'visit_all_series', 'discover_all_series', 'visit_all_anthology', 'discover_all_anthology']);
    const userCounts = new Map();
    for (const e of items) {
      if (skipTypes.has(e.type)) continue;
      const k = entryUserKey(e);
      userCounts.set(k, (userCounts.get(k) || 0) + 1);
    }

    const joinItems = items.filter(e => e.type === 'user_joined');
    const collapseJoins = joinItems.length >= JOIN_COLLAPSE_THRESHOLD;
    let joinGroupRendered = false;

    // Resolve direct membership before grouping creations so event order cannot
    // put an anthology's stories directly beneath the series.
    const containerScope = (e, id) => JSON.stringify([e.username, id]);
    const freshSeries = new Map();
    const freshAnthologies = new Map();
    for (const e of items) {
      if (e.type === 'series_created' && e.seriesId != null) {
        freshSeries.set(containerScope(e, e.seriesId), e);
      } else if (e.type === 'book_created' && e.isContainer) {
        freshAnthologies.set(containerScope(e, e.bookId), e);
      }
    }
    const batchChildrenByContainer = new Map();
    const batchConsumedChildren = new Set();
    for (const e of items) {
      if (e.type !== 'book_created') continue;
      const container = e.parentBookId != null
        ? freshAnthologies.get(containerScope(e, e.parentBookId))
        : freshSeries.get(containerScope(e, e.seriesId));
      if (!container || container === e) continue;
      if (!batchChildrenByContainer.has(container)) batchChildrenByContainer.set(container, []);
      batchChildrenByContainer.get(container).push(e);
      batchConsumedChildren.add(e);
    }

    // Today's additions to older containers get their own container heading.
    const looseKeyOf = e => e.parentBookId != null ? `a:${e.parentBookId}` : (e.seriesId != null ? `s:${e.seriesId}` : null);
    const looseGroups = new Map();
    const looseBatchChildren = new Map();
    for (const e of items) {
      if (e.type !== 'book_created' || batchConsumedChildren.has(e)) continue;
      const key = looseKeyOf(e);
      if (!key) continue;
      const gk = `${e.username}|${key}${e.isContainer ? ':anthologies' : ''}`;
      if (!looseGroups.has(gk)) looseGroups.set(gk, []);
      looseGroups.get(gk).push(e);
    }
    const looseBatchHeads = new Map();
    for (const group of looseGroups.values()) {
      const [head, ...rest] = group;
      looseBatchHeads.set(head, { ...head, type: head.isContainer ? 'series_anthologies_created' : head.parentBookId != null ? 'anthology_books_created' : 'series_books_created', creationBookCount: group.length, isNsfw: group.every(e => e.isNsfw) });
      looseBatchChildren.set(head, group);
      rest.forEach(c => batchConsumedChildren.add(c));
    }

    const creationKind = e => {
      if (e.type === 'series_created') return 'series';
      if (looseBatchHeads.get(e)?.type === 'series_books_created') return 'books_in_series';
      if (e.type === 'book_created' && e.parentBookId == null && e.seriesId == null) {
        return e.isContainer ? 'anthologies' : 'books';
      }
      return null;
    };
    const creationGroups = new Map();
    for (const e of items) {
      if (batchConsumedChildren.has(e)) continue;
      const kind = creationKind(e);
      if (!kind) continue;
      const key = JSON.stringify([e.username, kind]);
      if (!creationGroups.has(key)) creationGroups.set(key, { key, kind, items: [], count: 0 });
      const group = creationGroups.get(key);
      group.items.push(e);
      group.count += kind === 'books_in_series' ? looseBatchChildren.get(e).length : 1;
    }
    const creationGroupFor = new Map();
    for (const group of creationGroups.values()) {
      if (group.count < COLLAPSE_THRESHOLD || group.items.length < 2) continue;
      for (const e of group.items) {
        creationGroupFor.set(e, group);
      }
    }

    // A visible container takes the position of its newest same-day descendant.
    // Keep event dates and expansion keys intact; only the display order changes.
    const activityTime = e => new Date(e.type === 'announcement' ? e.updatedAt || e.completedAt : e.completedAt).getTime() || 0;
    const batchTime = e => (batchChildrenByContainer.get(e) || []).reduce((latest, child) =>
      Math.max(latest, batchTime(child)), activityTime(e));
    const catalogTime = e => (looseBatchChildren.get(e) || []).reduce((latest, child) =>
      Math.max(latest, batchTime(child)), batchTime(e));
    const creationTimes = new Map();
    for (const group of creationGroups.values()) {
      group.items.sort((a, b) => catalogTime(b) - catalogTime(a));
      creationTimes.set(group, group.items.reduce((latest, e) => Math.max(latest, catalogTime(e)), 0));
    }
    const displayTime = e => creationGroupFor.has(e) ? creationTimes.get(creationGroupFor.get(e)) : catalogTime(e);
    const orderedItems = items.filter(e => !batchConsumedChildren.has(e)).sort((a, b) => displayTime(b) - displayTime(a));

    function renderCatalogEntry(e, nested = false) {
      const loose = !nested && looseBatchChildren.has(e);
      const children = loose ? looseBatchChildren.get(e) : batchChildrenByContainer.get(e);
      const entry = (loose && looseBatchHeads.get(e)) || e;
      const { html: body, isParty, extraClass } = renderEntry(children?.length ? { ...entry, isNsfw: children.every(child => child.isNsfw) } : entry);
      if (!body) return '';
      let out = '';
      if (children) {
        const seriesClass = extraClass.includes('feed-created--series') ? ' feed-created--series' : '';
        out += `<div class="feed-catalog-group${seriesClass}">`;
        const containerKey = loose ? looseKeyOf(e) + (e.isContainer ? ':anthologies' : '') : e.type === 'series_created' ? `s:${e.seriesId}`
          : e.isContainer ? `a:${e.bookId}` : looseKeyOf(e);
        const batchKey = 'batch:' + JSON.stringify([e.username, containerKey]);
        const id = groupId(batchKey);
        const childHtml = children.map(child => renderCatalogEntry(child, true)).join('');
        out += `<div class="feed-entry${isParty ? ' feed-entry--party' : ''}${extraClass ? ' ' + extraClass : ''}">${body} `;
        out += `<button class="feed-group-toggle feed-group-toggle--inline" data-target="${id}" data-group-key="${escapeHtml(thisDayIndex + ':' + batchKey)}" aria-expanded="false">`;
        const countKey = children.every(child => child.isContainer)
          ? (children.length === 1 ? 'feed.anthology_in_batch' : 'feed.anthologies_in_batch')
          : children.some(child => child.isContainer) ? 'feed.items_in_batch'
            : (children.length === 1 ? 'feed.book_in_batch' : 'feed.books_in_batch');
        out += `<span class="feed-group-chevron">▶</span><span class="feed-group-count">${t(countKey, { n: children.length })}</span>`;
        out += `</button></div>`;
        out += `<div class="feed-group-body" id="${id}" hidden>${childHtml}</div></div>`;
      } else {
        out += `<div class="feed-entry${isParty ? ' feed-entry--party' : ''}${extraClass ? ' ' + extraClass : ''}">${body}</div>`;
      }
      return out;
    }

    const rendered = new Set();
    const renderedCreations = new Set();
    let out = '';
    for (const e of orderedItems) {
      const creationGroup = creationGroupFor.get(e);
      if (creationGroup) {
        if (renderedCreations.has(creationGroup.key)) continue;
        renderedCreations.add(creationGroup.key);
        const key = 'creations:' + creationGroup.key;
        const id = groupId(key);
        const seriesClass = (creationGroup.kind === 'series' || creationGroup.kind === 'books_in_series') ? ' feed-created--series' : '';
        out += `<div class="feed-user-group feed-user-group--created${seriesClass}">`;
        out += `<button class="feed-group-toggle" data-target="${id}" data-group-key="${escapeHtml(thisDayIndex + ':' + key)}" aria-expanded="false">`;
        out += `<span class="feed-group-chevron">▶</span>${renderGroupLabel(e, e.username)}<span class="feed-group-count">${t('feed.' + creationGroup.kind + '_created_today', { n: creationGroup.count })}</span>`;
        out += nsfwTag(creationGroup.items.every(item => (looseBatchHeads.get(item) || item).isNsfw));
        out += '</button>';
        out += `<div class="feed-group-body" id="${id}" hidden>${creationGroup.items.map(item => renderCatalogEntry(item)).join('')}</div></div>`;
        continue;
      }
      if (skipTypes.has(e.type) && e.type !== 'user_joined') {
        // Ratings and other one-time events stay outside ordinary action groups.
        out += renderCatalogEntry(e);
        continue;
      }
      if (e.type === 'user_joined') {
        if (collapseJoins) {
          if (joinGroupRendered) continue;
          joinGroupRendered = true;
          const id = groupId('__joins');
          const preview = joinItems.slice(0, 2).map(_makeEntryHtml).join('');
          const rest    = joinItems.slice(2).map(_makeEntryHtml).join('');
          out += `<div class="feed-user-group feed-user-group--joins">`;
          out += `<button class="feed-group-toggle" data-target="${id}" data-group-key="${escapeHtml(thisDayIndex + ':__joins')}" aria-expanded="false">`;
          out += `<span class="feed-group-chevron">▶</span><span class="feed-group-name">${t('feed.new_adventurers')}</span><span class="feed-group-count">${t('feed.joined_today', { n: joinItems.length })}</span>`;
          out += `</button>`;
          out += `<div class="feed-group-body" id="${id}" hidden>${preview}${rest}</div>`;
          out += `</div>`;
          continue;
        }
        const { html: body, isParty, extraClass } = renderEntry(e);
        if (body) out += `<div class="feed-entry${isParty ? ' feed-entry--party' : ''}${extraClass ? ' ' + extraClass : ''}">${body}</div>`;
        continue;
      }
      const k = entryUserKey(e);
      if (userCounts.get(k) >= COLLAPSE_THRESHOLD) {
        if (rendered.has(k)) continue;
        rendered.add(k);
        const userItems = items.filter(x => !skipTypes.has(x.type) && entryUserKey(x) === k);
        const id = groupId('user:' + k);
        const preview = userItems.slice(0, 2).map(_makeEntryHtml).join('');
        const rest    = userItems.slice(2).map(_makeEntryHtml).join('');
        const isPartyGroup = !!(e.usernames && e.usernames.length > 1);
        const label = renderGroupLabel(e, k);
        const partyTag = isPartyGroup ? ' <span class="feed-party-badge">party</span>' : '';
        out += `<div class="feed-user-group${isPartyGroup ? ' feed-user-group--party' : ''}">`;
        out += `<button class="feed-group-toggle" data-target="${id}" data-group-key="${escapeHtml(thisDayIndex + ':user:' + k)}" aria-expanded="false">`;
        out += `<span class="feed-group-chevron">▶</span>${label}<span class="feed-group-count">${t('feed.actions_today', { n: userItems.length })}</span>${partyTag}${nsfwTag(userItems.every(item => item.isNsfw))}`;
        out += `</button>`;
        out += `<div class="feed-group-body" id="${id}" hidden>${preview}${rest}</div>`;
        out += `</div>`;
        continue;
      }
      const { html: body, isParty, extraClass } = renderEntry(e);
      if (body) out += `<div class="feed-entry${isParty ? ' feed-entry--party' : ''}${extraClass ? ' ' + extraClass : ''}">${body}</div>`;
    }
    return out;
  }

  return renderDayItems;
}
