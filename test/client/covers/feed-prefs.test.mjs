import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
globalThis.localStorage = { getItem: () => null };
const { bookRatingTags } = await import('../../../public/js/content/book-labels.js');

test('restoring enabled feed covers redraws them without saving preferences again', () => {
  const source = readFileSync(new URL('../../../public/js/covers/prefs.js', import.meta.url), 'utf8')
    .replace(/^import .*;$/gm, '').replace(/^export /gm, '');
  const classes = new Set(['no-feed-day-covers']);
  let refreshes = 0, saves = 0, backgroundRefreshes = 0;
  const guestPrefs = {};
  const checkbox = { checked: false };
  const coversState = { _feedDayCovers: false, _coverTooltipTitlePct: 100,
    _hooks: { refreshDayCovers: () => refreshes++, savePrefs: () => saves++ } };
  const context = vm.createContext({ coversState,
    localStorage: { setItem() {} }, getToken: () => 'player',
    syncCoverLanguageSettings() {},
    selectedCoverLanguages: () => coversState._coverDisplayLanguages ?? ['en'],
    _setCoverFavoritesFromPrefs() {}, _effectiveLandingCoverSource: () => 'public',
    _landingCoverPool: () => [],
    _refreshCoversDisplay() {},
    applyNsfwPreference: value => { guestPrefs.nsfw = value; },
    applyFloatiesPreference() {},
    applySeasonalEventsPreference: value => { guestPrefs.seasonal = value; },
    refreshLandingCoverVisibility: () => backgroundRefreshes++,
    document: { body: { classList: { toggle: (name, on) => on ? classes.add(name) : classes.delete(name) } },
      documentElement: { style: { setProperty() {} } },
      getElementById: id => id === 'feed-day-covers-cb' ? checkbox : null },
  });
  vm.runInContext(source, context);
  context.setCoversPrefsState({ feedDayCovers: '1' });
  assert.equal(classes.has('no-feed-day-covers'), false);
  assert.equal(checkbox.checked, true);
  assert.equal(refreshes, 1, 'restoring the enabled state must repopulate unloaded stacks');
  assert.equal(saves, 0);
  context.setCoversPrefsState({ coverDisplayLanguages: ['bg'] });
  assert.equal(backgroundRefreshes, 1, 'a synced language preference refreshes the wallpaper immediately');
  context.setCoversPrefsState({ coverDisplayLanguages: ['bg'] });
  assert.equal(backgroundRefreshes, 1, 'an unchanged preference does not restart rotation');
  assert.equal(saves, 0, 'synced preferences are not saved again');
  coversState._feedDayCovers = false;
  context._persistFeedDayCoversPref();
  assert.equal(classes.has('no-feed-day-covers'), true);
  coversState._feedDayCovers = true;
  context._persistFeedDayCoversPref();
  assert.equal(refreshes, 2, 'each re-enable schedules one redraw');
  assert.equal(saves, 2);

});
