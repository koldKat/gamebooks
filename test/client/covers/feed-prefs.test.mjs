import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
globalThis.localStorage = { getItem: () => null };
const { bookRatingTags } = await import('../../../public/js/content/book-labels.js');

test('reduced motion is enabled even if the device has an old opt-out', () => {
  const source = readFileSync(new URL('../../../public/js/covers/state.js', import.meta.url), 'utf8')
    .replace(/^import .*;$/gm, '')
    .replace('export const coverBrowseDefaults', 'const coverBrowseDefaults')
    .replace('export const coversState', 'globalThis.coversState');
  for (const saved of [null, '0', '1']) {
    const context = vm.createContext({
      bookRatingTags,
      localStorage: { getItem: key => key === 'reduce-motion' ? saved : null },
      window: { matchMedia: () => ({ matches: true }) },
    });
    vm.runInContext(source, context);
    assert.equal(context.coversState._reduceMotion, true);
  }
});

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
  coversState._reduceMotion = true;
  context.resetGuestCoversPrefs();
  assert.deepEqual(guestPrefs, { nsfw: '1', seasonal: '1' });
  assert.equal(coversState._reduceMotion, true, 'logout preserves reduced motion');
  assert.equal(classes.has('reduce-motion'), true);
  context.setCoversPrefsState({ reduceMotion: '0' });
  assert.equal(classes.has('reduce-motion'), true, 'stale account settings cannot re-enable animations');
});
