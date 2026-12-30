import { feedHooks as _hooks } from './state.js';
import { escapeHtml } from '../core/util.js';
import { publicName } from '../core/public-name.js';
import { t } from '../i18n.js';
import { _runTooltip, _runN, _firstResultRunLabel, _seriesTag, formatAnnBody } from './formatting.js';
import { bookLanguageFlag } from '../content/book-languages.js';
import { bookContentTags } from '../content/book-labels.js';
import { renderFeedTime } from './timestamps.js';

export function _makeEntryHtml(entry, trailing = '', at = entry.completedAt) {
  const { html, isParty, extraClass } = renderEntry(entry);
  if (!html) return '';
  const classes = `feed-entry${isParty ? ' feed-entry--party' : ''}${extraClass ? ' ' + extraClass : ''}`;
  if (entry.type === 'announcement') return `<div class="${classes}">${html}</div>`;
  return `<div class="${classes}"><div class="feed-entry-content">${html}${trailing}</div>${renderFeedTime(at)}</div>`;
}

export function renderEntry(e) {
  const isParty = !!(e.usernames && e.usernames.length > 1);
  let extraClass = '';
  let userEl;
  if (isParty) {
    userEl = [...e.usernames].sort((a, b) => a.username.localeCompare(b.username)).map(u => {
      const dn = escapeHtml(publicName(_hooks.displayFor?.(u.username) ?? u.username));
      const av = u.avatarUrl ? ` data-avatar="${escapeHtml(u.avatarUrl)}"` : '';
      const level = Number.isFinite(+u.userLevel) ? ` data-user-level="${+u.userLevel}"` : '';
      const userTitle = u.userTitle ? ` data-user-title="${escapeHtml(u.userTitle)}"` : '';
      return u.userPublicProfile
        ? `<button class="feed-user feed-user-pub" data-username="${escapeHtml(u.username)}"${av}${level}${userTitle}>${dn}</button>${_hooks.adminBadge?.(u.username) ?? ''}${_hooks.authorBadge?.(u.username) ?? ''}${_hooks.contributorBadge?.(u.username) ?? ''}${_hooks.moderatorBadge?.(u.username) ?? ''}${_hooks.squireBadge?.(u.username) ?? ''}`
        : `<span class="feed-user"${av}${level}${userTitle}>${dn}</span>${_hooks.adminBadge?.(u.username) ?? ''}${_hooks.authorBadge?.(u.username) ?? ''}${_hooks.contributorBadge?.(u.username) ?? ''}${_hooks.moderatorBadge?.(u.username) ?? ''}${_hooks.squireBadge?.(u.username) ?? ''}`;
    }).join('<span class="feed-party-sep">, </span>');
  } else {
    const dn     = escapeHtml(publicName(_hooks.displayFor?.(e.username) ?? e.username));
    const user   = escapeHtml(e.username);
    const avatar = e.avatarUrl ? ` data-avatar="${escapeHtml(e.avatarUrl)}"` : '';
    const level  = Number.isFinite(+e.userLevel) ? ` data-user-level="${+e.userLevel}"` : '';
    const userTitle = e.userTitle ? ` data-user-title="${escapeHtml(e.userTitle)}"` : '';
    const badge  = (_hooks.adminBadge?.(e.username) ?? '') + (_hooks.authorBadge?.(e.username) ?? '') + (_hooks.contributorBadge?.(e.username) ?? '') + (_hooks.moderatorBadge?.(e.username) ?? '') + (_hooks.squireBadge?.(e.username) ?? '');
    userEl = e.userPublicProfile
      ? `<button class="feed-user feed-user-pub" data-username="${user}"${avatar}${level}${userTitle}>${dn}</button>${badge}`
      : `<span class="feed-user"${avatar}${level}${userTitle}>${dn}</span>${badge}`;
  }
  const anthologyTag = () => e.parentBookName
      ? (e.parentBookIsPublic
          ? ` <a href="/anthology/${e.parentBookId}" class="feed-anthology-tag" data-anthology-id="${e.parentBookId}" data-anthology-name="${escapeHtml(e.parentBookName)}"${e.parentCoverUrl ? ` data-cover="${escapeHtml(e.parentCoverUrl)}"` : ''}>${escapeHtml(e.parentBookName)}</a>`
          : ` <span class="feed-anthology-tag">${escapeHtml(e.parentBookName)}</span>`)
      : '';
  const contentTags = bookContentTags({
    age: e.ageRating,
    exclusive: e.isExclusive,
    adapted: e.isAdaptation,
    nsfw: e.isNsfw,
    translated: e.isFanTranslation,
    nsfwClass: 'feed-nsfw-tag',
  });
  const bookBtn = (id, name) => {
    const collectionTag = anthologyTag();
    const seriesTag = e.seriesName && e.seriesId
      ? (e.seriesIsPublic
          ? ` <a href="/series/${e.seriesId}" class="feed-series-tag" data-series-id="${e.seriesId}" data-series-name="${escapeHtml(e.seriesName)}">${escapeHtml(e.seriesName)}${e.seriesNumber ? ' #' + escapeHtml(e.seriesNumber) : ''}</a>`
          : ` <span class="feed-series-tag" style="cursor:default">${escapeHtml(e.seriesName)}${e.seriesNumber ? ' #' + escapeHtml(e.seriesNumber) : ''}</span>`)
      : '';
    // Use the anthology title itself as the colored pill.
    const isAnthology = e.isContainer || e.is_container || e.type.endsWith('_anthology');
    const flag = bookLanguageFlag(e.bookLanguage);
    const tags = flag + (isAnthology ? '' : contentTags) + collectionTag + seriesTag;
    const pillClass = isAnthology ? ' feed-anthology-pill' : '';
    if (!e.bookIsPublic) return `<span class="feed-book${pillClass}">${escapeHtml(name)}</span>${tags}`;
    const effectiveCover = e.coverUrl || e.parentCoverUrl || null;
    const cover = effectiveCover ? ` data-cover="${escapeHtml(effectiveCover)}"` : '';
    const parentAttrs = e.parentBookId
      ? ` data-parent-id="${e.parentBookId}" data-parent-name="${escapeHtml(e.parentBookName)}"`
      : '';
    return `<a href="/book/${id}" class="feed-book feed-book-btn${pillClass}" data-book-id="${id}" data-book-name="${escapeHtml(name)}"${cover}${parentAttrs}>${escapeHtml(name)}</a>${tags}`;
  };
  const verbLabel = cls => cls === 'won' ? t('feed.verb.won') : cls === 'died' ? t('feed.verb.died') : t('feed.verb.lost');
  const nounLabel = isContainer => isContainer ? t('feed.noun.anthology') : t('feed.noun.book');

  let html = '';
  if (e.type === 'run_completed') {
    const isWin  = e.result === 'success';
    const isBattle = e.result === 'battle';
    const verbCls = isWin ? 'won' : isBattle ? 'died' : 'lost';
    const verb = verbLabel(verbCls);
    const verbEl = e.runIsPublic
      ? `<button class="feed-verb ${verbCls} feed-verb-pub" data-book-id="${e.bookId}" data-user-id="${e.userId}" data-run-index="${e.runIndex}" data-tooltip="${escapeHtml(_runTooltip(e))}">${verb}</button>`
      : `<span class="feed-verb ${verbCls}">${verb}</span>`;
    html = t('feed.tmpl.run_completed', { user: userEl, verb: verbEl, book: bookBtn(e.bookId, e.bookName), n: _runN(e.runIndex) });
  } else if (e.type === 'book_created') {
    html = t('feed.tmpl.created', { user: userEl, noun: nounLabel(e.isContainer), book: bookBtn(e.bookId, e.bookName) });
    extraClass = 'feed-entry--created';
  } else if (e.type === 'book_added') {
    html = t('feed.tmpl.added', { user: userEl, noun: nounLabel(e.isContainer), book: bookBtn(e.bookId, e.bookName) });
  } else if (e.type === 'series_books_created' || e.type === 'series_anthologies_created') {
    html = t('feed.tmpl.created_in_series', { user: userEl, noun: t(e.type === 'series_anthologies_created' ? (e.creationBookCount === 1 ? 'feed.noun.anthology' : 'feed.noun.anthologies') : (e.creationBookCount === 1 ? 'feed.noun.book' : 'feed.noun.books')), series: _seriesTag(e) });
    extraClass = 'feed-entry--created feed-created--series';
  } else if (e.type === 'anthology_books_created') {
    html = t('feed.tmpl.created_in_anthology', { user: userEl, noun: t(e.creationBookCount === 1 ? 'feed.noun.book' : 'feed.noun.books'), anthology: anthologyTag() });
    extraClass = 'feed-entry--created';
  } else if (e.type === 'series_created') {
    html = t('feed.tmpl.created_series', { user: userEl, series: _seriesTag(e) });
    extraClass = 'feed-entry--created feed-created--series';
  } else if (e.type === 'series_added') {
    html = t('feed.tmpl.added_series', { user: userEl, series: _seriesTag(e) });
  } else if (e.type === 'series_run_started') {
    // Keep book-first ordering with its attached series tag.
    html = e.bookName
      ? t('feed.tmpl.series_run_started_in', { user: userEl, n: e.runIndex + 1, book: bookBtn(e.bookId, e.bookName) })
      : t('feed.tmpl.series_run_started', { user: userEl, n: e.runIndex + 1, series: _seriesTag(e) });
  } else if (e.type === 'series_run_completed') {
    const isWin    = e.result === 'success';
    const isBattle = e.result === 'battle';
    const verbCls  = isWin ? 'won' : isBattle ? 'died' : 'lost';
    const verb = verbLabel(verbCls);
    const verbEl   = e.runIsPublic
      ? `<button class="feed-verb ${verbCls} feed-verb-pub" data-book-id="${e.seriesId}" data-user-id="${e.userId}" data-run-index="${e.runIndex}" data-series-run="1" data-tooltip="${escapeHtml(_runTooltip(e))}">${verb}</button>`
      : `<span class="feed-verb ${verbCls}">${verb}</span>`;
    html = e.bookName
      ? t('feed.tmpl.series_run_completed_in', { user: userEl, verb: verbEl, n: e.runIndex + 1, book: bookBtn(e.bookId, e.bookName) })
      : t('feed.tmpl.series_run_completed', { user: userEl, verb: verbEl, n: e.runIndex + 1, series: _seriesTag(e) });
  } else if (e.type === 'run_started') {
    html = t('feed.tmpl.run_started', { user: userEl, n: _runN(e.runIndex), book: bookBtn(e.bookId, e.bookName) });
  } else if (e.type === 'user_joined') {
    const tmpl = e.joinTemplate || t('feed.join_default');
    html = tmpl.replaceAll('{name}', () => userEl);
    extraClass = 'feed-entry--join';
  } else if (e.type === 'job_level_up') {
    extraClass = 'feed-entry--joblevel';
    html = e.jobLevelUpTemplate
      ? escapeHtml(e.jobLevelUpTemplate).replace(/\{(name|level|title)\}/g, (_, key) => ({
        name: userEl,
        level: `<span class="feed-level">${e.level}</span>`,
        title: `<span class="feed-title">${escapeHtml(e.levelTitle)}</span>`,
      })[key])
      : t('feed.job_levelup', { user: userEl,
        level: `<span class="feed-level">${e.level}</span>`,
        title: `<span class="feed-title">${escapeHtml(e.levelTitle)}</span>` });
  } else if (e.type === 'level_up') {
    extraClass = 'feed-entry--levelup';
    const lvTmpl = e.levelUpTemplate || t('feed.levelup_default');
    html = lvTmpl.replace(/\{(name|title|level)\}/g, (_, key) => ({
      name: userEl,
      title: `<span class="feed-title">${escapeHtml(e.levelTitle)}</span>`,
      level: `<span class="feed-level">${e.level}</span>`,
    })[key]);
  } else if (e.type === 'all_visited') {
    html = t('feed.tmpl.all_visited', { user: userEl, book: bookBtn(e.bookId, e.bookName) });
  } else if (e.type === 'all_discovered') {
    html = t('feed.tmpl.all_discovered', { user: userEl, book: bookBtn(e.bookId, e.bookName) });
  } else if (e.type === 'first_win') {
    const verb = t('feed.verb.won');
    const wonEl = (e.runIsPublic && e.runIndex != null)
      ? `<button class="feed-verb won feed-verb-pub" data-book-id="${e.bookId}" data-user-id="${e.userId}" data-run-index="${e.runIndex}" data-tooltip="${escapeHtml(_runTooltip(e))}">${verb}</button>`
      : `<span class="feed-verb won">${verb}</span>`;
    const runLabel = _firstResultRunLabel(e);
    html = t('feed.tmpl.first_result', { user: userEl, verb: wonEl, book: bookBtn(e.bookId, e.bookName), run: runLabel, first_time: t('feed.first_time') });
  } else if (e.type === 'first_loss') {
    const verb = t('feed.verb.lost');
    const verbEl   = (e.runIsPublic && e.runIndex != null)
      ? `<button class="feed-verb lost feed-verb-pub" data-book-id="${e.bookId}" data-user-id="${e.userId}" data-run-index="${e.runIndex}" data-tooltip="${escapeHtml(_runTooltip(e))}">${verb}</button>`
      : `<span class="feed-verb lost">${verb}</span>`;
    const runLabel = _firstResultRunLabel(e);
    html = t('feed.tmpl.first_result', { user: userEl, verb: verbEl, book: bookBtn(e.bookId, e.bookName), run: runLabel, first_time: t('feed.first_time') });
  } else if (e.type === 'first_battle_death') {
    const verbEl   = (e.runIsPublic && e.runIndex != null)
      ? `<button class="feed-verb lost feed-verb-pub" data-book-id="${e.bookId}" data-user-id="${e.userId}" data-run-index="${e.runIndex}" data-tooltip="${escapeHtml(_runTooltip(e))}">${t('feed.verb.fell_in_battle')}</button>`
      : `<span class="feed-verb lost">${t('feed.verb.fell_in_battle')}</span>`;
    const runLabel = _firstResultRunLabel(e);
    html = t('feed.tmpl.first_result', { user: userEl, verb: verbEl, book: bookBtn(e.bookId, e.bookName), run: runLabel, first_time: t('feed.first_time') });
  } else if (e.type === 'won_all_series') {
    html = t('feed.tmpl.won_all', { user: userEl, target: _seriesTag(e) });
  } else if (e.type === 'won_all_anthology') {
    html = t('feed.tmpl.won_all', { user: userEl, target: bookBtn(e.bookId, e.bookName) });
  } else if (e.type === 'visit_all_series') {
    html = t('feed.tmpl.visit_all', { user: userEl, target: _seriesTag(e) });
  } else if (e.type === 'discover_all_series') {
    html = t('feed.tmpl.discover_all', { user: userEl, target: _seriesTag(e) });
  } else if (e.type === 'visit_all_anthology') {
    html = t('feed.tmpl.visit_all', { user: userEl, target: bookBtn(e.bookId, e.bookName) });
  } else if (e.type === 'discover_all_anthology') {
    html = t('feed.tmpl.discover_all', { user: userEl, target: bookBtn(e.bookId, e.bookName) });
  } else if (e.type === 'party_formed') {
    html = t('feed.tmpl.party_formed', { user: userEl, book: bookBtn(e.bookId, e.bookName), together: t('feed.together'), party: t('feed.party_badge') });
  } else if (e.type === 'book_rated') {
    html = t('feed.tmpl.rated', { user: userEl, noun: nounLabel(e.isContainer), book: bookBtn(e.bookId, e.bookName), stars: _hooks.starsHtml?.(e.rating) ?? '' });
    extraClass = 'feed-entry--rated';
  } else if (e.type === 'series_rated') {
    html = t('feed.tmpl.rated_series', { user: userEl, series: _seriesTag(e), stars: _hooks.starsHtml?.(e.rating) ?? '' });
    extraClass = 'feed-entry--rated';
  } else if (e.type === 'announcement') {
    html = `<fieldset class="feed-announcement"><legend class="feed-ann-title"><span class="feed-ann-heading"><span class="feed-ann-name">${escapeHtml(e.title)}</span>${renderFeedTime(e.createdAt ?? e.completedAt)}</span></legend><div class="feed-ann-body">${formatAnnBody(e.body, e.bookCovers, e.authorPortraits)}</div></fieldset>`;
  }
  if (isParty && html && e.type !== 'party_formed') html += ` <span class="feed-party-badge">${t('feed.party_badge')}</span>`;
  return { html, isParty, extraClass };
}
