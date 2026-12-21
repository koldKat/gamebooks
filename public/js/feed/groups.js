import { feedHooks as _hooks } from './state.js';
import { escapeHtml } from '../core/util.js';
import { publicName } from '../core/public-name.js';
import { t } from '../i18n.js';
import { _makeEntryHtml } from './entries.js';
import { renderFeedTime } from './timestamps.js';

const groupChevron = '<span class="feed-group-chevron" aria-hidden="true"></span>';

export function createDayRenderer({ asRows = false, expandedGroups = null } = {}) {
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
    const groupKey = key => `${thisDayIndex}:${key}`.replaceAll('\0', '\uFFFD');
    const groupId = key => 'feed-collapse-' + encodeURIComponent(`${thisDayIndex}:${key}`);
    function renderGroupBody(key, renderChildren) {
      const children = !expandedGroups || expandedGroups.has(groupKey(key)) ? renderChildren() : '';
      return `<div class="feed-group-body" id="${groupId(key)}" hidden>${children}</div>`;
    }
    // Keep one-time book, series, and anthology achievements outside ordinary action groups.
    const skipTypes = new Set(['announcement', 'level_up', 'job_level_up', 'user_joined', 'book_rated', 'series_rated', 'book_created', 'series_created', 'all_visited', 'all_discovered', 'first_win', 'first_loss', 'first_battle_death', 'visit_all_series', 'discover_all_series', 'visit_all_anthology', 'discover_all_anthology']);
    const itemsByUser = new Map();
    for (const e of items) {
      if (skipTypes.has(e.type)) continue;
      const k = entryUserKey(e);
      if (!itemsByUser.has(k)) itemsByUser.set(k, []);
      itemsByUser.get(k).push(e);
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
      const containerType = looseBatchHeads.get(e)?.type;
      if (containerType === 'series_books_created') return 'books_in_series';
      if (containerType === 'anthology_books_created') return 'books_in_anthologies';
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
      if (!creationGroups.has(key)) creationGroups.set(key, { key, kind, items: [] });
      creationGroups.get(key).items.push(e);
    }
    const creationGroupFor = new Map();
    for (const group of creationGroups.values()) {
      if (group.items.length < COLLAPSE_THRESHOLD) continue;
      for (const e of group.items) {
        creationGroupFor.set(e, group);
      }
    }

    // A visible container takes the position of its newest same-day descendant.
    // Use that time for both sorting and the group header without changing child dates or keys.
    const activityTime = e => new Date(e.type === 'announcement' ? e.createdAt ?? e.completedAt : e.completedAt).getTime() || 0;
    const latestTime = (entries, getTime = activityTime) =>
      entries.reduce((latest, entry) => Math.max(latest, getTime(entry)), 0);
    const batchTimes = new Map();
    function batchTime(e) {
      if (!batchTimes.has(e)) {
        const latest = (batchChildrenByContainer.get(e) || []).reduce((time, child) =>
          Math.max(time, batchTime(child)), activityTime(e));
        batchTimes.set(e, latest);
      }
      return batchTimes.get(e);
    }
    const catalogTimes = new Map();
    function catalogTime(e) {
      if (!catalogTimes.has(e)) {
        const latest = (looseBatchChildren.get(e) || []).reduce((time, child) =>
          Math.max(time, batchTime(child)), batchTime(e));
        catalogTimes.set(e, latest);
      }
      return catalogTimes.get(e);
    }
    const creationTimes = new Map();
    for (const group of creationGroups.values()) {
      group.items.sort((a, b) => catalogTime(b) - catalogTime(a));
      creationTimes.set(group, latestTime(group.items, catalogTime));
    }
    const displayTime = e => creationGroupFor.has(e) ? creationTimes.get(creationGroupFor.get(e)) : catalogTime(e);
    const announcementPriority = e => Number(e.type === 'announcement');
    const orderedItems = items.filter(e => !batchConsumedChildren.has(e)).sort((a, b) =>
      announcementPriority(b) - announcementPriority(a) || displayTime(b) - displayTime(a));

    function renderCatalogEntry(e, nested = false) {
      const loose = !nested && looseBatchChildren.has(e);
      const children = loose ? looseBatchChildren.get(e) : batchChildrenByContainer.get(e);
      const entry = (loose && looseBatchHeads.get(e)) || e;
      if (!children?.length) return _makeEntryHtml(entry);
      const seriesClass = ['series_created', 'series_books_created', 'series_anthologies_created'].includes(entry.type)
        ? ' feed-created--series' : '';
      const containerKey = loose ? looseKeyOf(e) + (e.isContainer ? ':anthologies' : '') : e.type === 'series_created' ? `s:${e.seriesId}`
        : e.isContainer ? `a:${e.bookId}` : looseKeyOf(e);
      const batchKey = 'batch:' + JSON.stringify([e.username, containerKey]);
      const id = groupId(batchKey);
      const countKey = children.every(child => child.isContainer)
        ? (children.length === 1 ? 'feed.anthology_in_batch' : 'feed.anthologies_in_batch')
        : children.some(child => child.isContainer) ? 'feed.items_in_batch'
          : (children.length === 1 ? 'feed.book_in_batch' : 'feed.books_in_batch');
      const toggle = ` <button class="feed-group-toggle feed-group-toggle--inline" data-target="${id}" data-group-key="${escapeHtml(groupKey(batchKey))}" aria-expanded="false">${groupChevron}<span class="feed-group-count">${t(countKey, { n: children.length })}</span></button>`;
      const row = _makeEntryHtml(entry, toggle,
        loose ? catalogTime(e) : batchTime(e));
      const body = renderGroupBody(batchKey, () => children.map(child => renderCatalogEntry(child, true)).join(''));
      return `<div class="feed-catalog-group${seriesClass}">${row}${body}</div>`;
    }

    const rendered = new Set();
    const renderedCreations = new Set();
    const rows = [];
    for (const e of orderedItems) {
      const creationGroup = creationGroupFor.get(e);
      if (creationGroup) {
        if (renderedCreations.has(creationGroup.key)) continue;
        renderedCreations.add(creationGroup.key);
        const key = 'creations:' + creationGroup.key;
        const id = groupId(key);
        const seriesClass = (creationGroup.kind === 'series' || creationGroup.kind === 'books_in_series') ? ' feed-created--series' : '';
        let out = `<div class="feed-user-group feed-user-group--created${seriesClass}">`;
        out += `<button class="feed-group-toggle" data-target="${id}" data-group-key="${escapeHtml(groupKey(key))}" aria-expanded="false">`;
        out += `${renderGroupLabel(e, e.username)}${groupChevron}<span class="feed-group-count">${t('feed.' + creationGroup.kind + '_created_today', { n: creationGroup.items.length })}</span>`;
        out += renderFeedTime(creationTimes.get(creationGroup), { insideButton: true });
        out += '</button>';
        out += renderGroupBody(key, () => creationGroup.items.map(item => renderCatalogEntry(item)).join('')) + '</div>';
        rows.push(out);
        continue;
      }
      if (skipTypes.has(e.type) && e.type !== 'user_joined') {
        // Ratings and other one-time events stay outside ordinary action groups.
        rows.push(renderCatalogEntry(e));
        continue;
      }
      if (e.type === 'user_joined') {
        if (collapseJoins) {
          if (joinGroupRendered) continue;
          joinGroupRendered = true;
          const key = '__joins';
          const id = groupId(key);
          let out = `<div class="feed-user-group feed-user-group--joins">`;
          out += `<button class="feed-group-toggle" data-target="${id}" data-group-key="${escapeHtml(groupKey(key))}" aria-expanded="false">`;
          out += `<span class="feed-group-name">${t('feed.new_adventurers')}</span>${groupChevron}<span class="feed-group-count">${t('feed.joined_today', { n: joinItems.length })}</span>`;
          out += `${renderFeedTime(latestTime(joinItems), { insideButton: true })}</button>`;
          out += renderGroupBody(key, () => joinItems.map(item => _makeEntryHtml(item)).join(''));
          out += `</div>`;
          rows.push(out);
          continue;
        }
        rows.push(_makeEntryHtml(e));
        continue;
      }
      const k = entryUserKey(e);
      const userItems = itemsByUser.get(k);
      if (userItems?.length >= COLLAPSE_THRESHOLD) {
        if (rendered.has(k)) continue;
        rendered.add(k);
        const key = 'user:' + k;
        const id = groupId(key);
        const isPartyGroup = !!(e.usernames && e.usernames.length > 1);
        const label = renderGroupLabel(e, k);
        const partyTag = isPartyGroup ? ' <span class="feed-party-badge">party</span>' : '';
        let out = `<div class="feed-user-group${isPartyGroup ? ' feed-user-group--party' : ''}">`;
        out += `<button class="feed-group-toggle" data-target="${id}" data-group-key="${escapeHtml(groupKey(key))}" aria-expanded="false">`;
        out += `${label}${groupChevron}<span class="feed-group-count">${t('feed.actions_today', { n: userItems.length })}</span>${partyTag}`;
        out += `${renderFeedTime(latestTime(userItems), { insideButton: true })}</button>`;
        out += renderGroupBody(key, () => userItems.map(item => _makeEntryHtml(item)).join(''));
        out += `</div>`;
        rows.push(out);
        continue;
      }
      rows.push(_makeEntryHtml(e));
    }
    return asRows ? rows.filter(Boolean) : rows.join('');
  }

  return renderDayItems;
}
