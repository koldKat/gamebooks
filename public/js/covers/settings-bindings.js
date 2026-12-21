import { coverLanguageCodes, coverLanguageFlag } from './search-filters.js';
import { syncCoverLanguageSettings, _coverTooltipTitlePercent } from './filters.js';
import { _refreshCoversDisplay } from './grid.js';
import { _finishLandingBgDrag, _applyLandingBgPosition, _canDragLandingBg, _updateLandingBgDragUi } from './background.js';
import { _applyCoverTooltipTitlePrefs, _persistCoverTooltipPrefs, _applyReduceMotionPref, _persistReduceMotionPref, _applyFeedDayCoversPref, _persistFeedDayCoversPref, _applyFeedGlassCardsPref, _persistFeedGlassCardsPref, _applyLandingBgHiddenPref, _persistLandingBgHiddenPref, _applyLandingCoverSourcePrefs, _persistLandingCoverSourcePref, _toggleCoverTooltipSettings } from './prefs.js';
import { coversState } from './state.js';
import { getToken } from '../core/state.js';
import { t } from '../i18n.js';
import { initSeasonalEventSettings } from '../seasonal-events/preferences.js';
import { initFloatiesSettings } from '../progression/floaties.js';
import { initTrackerDisplaySetting } from '../ui-helpers/tracker-display.js';
import { initNsfwSettings } from '../content/nsfw.js';
import { loadCovers, refreshNsfwCatalogDisplay } from './data.js';
import { refreshLandingCoverVisibility } from './background.js';

function initCoverLanguageSettings() {
  const flags = document.getElementById('cover-language-settings-flags');
  if (!flags) return;
  const locale = document.documentElement.lang || 'en';
  const displayNames = new Intl.DisplayNames(locale, { type: 'language' });
  const languages = coverLanguageCodes.map(code => [code, displayNames.of(code === 'zh' ? 'cmn' : code)]);
  languages.sort((a, b) => a[1].localeCompare(b[1], locale));
  for (const [code, name] of languages) {
    const label = document.createElement('label');
    label.dataset.tooltip = name;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'cover-display-language';
    input.value = code;
    input.setAttribute('aria-label', name);
    input.dataset.tooltip = name;
    input.setAttribute('data-tooltip-focus', '');
    const image = document.createElement('img');
    image.alt = '';
    image.src = `https://flagcdn.com/w20/${coverLanguageFlag(code)}.png`;
    label.append(input, image);
    flags.append(label);
  }
  flags.addEventListener('change', event => {
    const options = Array.from(flags.querySelectorAll('input[name="cover-display-language"]'));
    const languages = event.target.id === 'cover-display-all-languages'
      ? (event.target.checked ? [...coverLanguageCodes].sort() : null)
      : options.filter(input => input.checked).map(input => input.value).sort();
    if (getToken()) {
      coversState._coverDisplayLanguages = languages;
      coversState._hooks.savePrefs?.({ coverDisplayLanguages: languages });
    } else {
      coversState._guestCoverDisplayLanguages = languages;
    }
    syncCoverLanguageSettings();
    _refreshCoversDisplay();
    refreshLandingCoverVisibility();
  });
  syncCoverLanguageSettings();
}

export function _initCoverSettings() {
  initNsfwSettings(patch => coversState._hooks.savePrefs?.(patch));
  document.addEventListener('nsfw-preference-changed', () => {
    if (!refreshNsfwCatalogDisplay()) loadCovers({ force: true });
    refreshLandingCoverVisibility();
  });
  initSeasonalEventSettings(patch => coversState._hooks.savePrefs?.(patch));
  initFloatiesSettings(patch => coversState._hooks.savePrefs?.(patch));
  initTrackerDisplaySetting(patch => coversState._hooks.savePrefs?.(patch));
  // Initial pref application
  _applyCoverTooltipTitlePrefs();
  _applyLandingCoverSourcePrefs();
  _applyReduceMotionPref();
  _applyFeedDayCoversPref();
  _applyFeedGlassCardsPref();
  _applyLandingBgHiddenPref();

  initCoverLanguageSettings();

  // Cover tooltip size and weight
  document.getElementById('cover-tooltip-size-dec')?.addEventListener('click', () => {
    coversState._coverTooltipTitlePct = Math.max(100, _coverTooltipTitlePercent() - 10);
    _persistCoverTooltipPrefs();
  });
  document.getElementById('cover-tooltip-size-inc')?.addEventListener('click', () => {
    coversState._coverTooltipTitlePct = Math.min(150, _coverTooltipTitlePercent() + 10);
    _persistCoverTooltipPrefs();
  });
  document.getElementById('cover-tooltip-bold-cb')?.addEventListener('change', e => {
    coversState._coverTooltipTitleBold = !!e.target.checked;
    _persistCoverTooltipPrefs();
  });
  document.getElementById('reduce-motion-cb')?.addEventListener('change', e => {
    coversState._reduceMotion = !!e.target.checked;
    _persistReduceMotionPref();
    // The 60s landing rotation keeps running either way (reduce-motion only
    // calms the transition via CSS) - nothing to start/stop here.
  });
  document.getElementById('feed-day-covers-cb')?.addEventListener('change', e => {
    coversState._feedDayCovers = !!e.target.checked;
    _persistFeedDayCoversPref();
  });
  document.getElementById('feed-glass-cards-cb')?.addEventListener('change', e => {
    coversState._feedGlassCards = !!e.target.checked;
    _persistFeedGlassCardsPref();
  });

  // Covers overlays (own mousedown tracker to avoid sharing main.js _mousedownOnOverlay)
  let _overlayMousedownTarget = null;
  document.getElementById('cover-tooltip-settings-overlay')?.addEventListener('mousedown', e => { _overlayMousedownTarget = e.target === e.currentTarget ? e.target : null; });
  document.getElementById('cover-tooltip-settings-overlay')?.addEventListener('click', e => {
    if (e.target === e.currentTarget && _overlayMousedownTarget === e.target) _toggleCoverTooltipSettings(false);
  });
  document.getElementById('cover-tooltip-settings-close')?.addEventListener('click', () => _toggleCoverTooltipSettings(false));

  // Cover rotation source radio
  document.querySelectorAll('input[name="cover-rotation-source"]').forEach(radio => {
    radio.addEventListener('change', e => {
      coversState._landingCoverSource = e.target.value === 'mine' ? 'mine' : 'public';
      _persistLandingCoverSourcePref();
    });
  });

  // Landing bg context menu
  const _landingCtxMenu = document.getElementById('landing-ctx-menu');
  function _showLandingCtxMenu(x, y) {
    if (!_landingCtxMenu) return;
    document.getElementById('landing-ctx-toggle-btn').textContent = coversState._landingBgHidden ? t('bg.show_background') : t('bg.hide_background');
    _landingCtxMenu.style.display = 'block';
    const mw = _landingCtxMenu.offsetWidth, mh = _landingCtxMenu.offsetHeight;
    _landingCtxMenu.style.left = `${Math.min(x, window.innerWidth  - mw - 8)}px`;
    _landingCtxMenu.style.top  = `${Math.min(y, window.innerHeight - mh - 8)}px`;
  }
  function _hideLandingCtxMenu() { if (_landingCtxMenu) _landingCtxMenu.style.display = 'none'; }
  document.getElementById('landing-wrapper')?.addEventListener('contextmenu', e => {
    if (!getToken()) return;
    if (e.target.closest('button, a, input, textarea, select, label, .cover-thumb, .feed-entry, .feed-user-group, .feed-pinned-card, .feed-day-card, #app-banner, #covers-panel, #feed-panel, #books-xp-summary, .books-container')) return;
    e.preventDefault();
    _showLandingCtxMenu(e.clientX, e.clientY);
  });
  document.getElementById('landing-ctx-toggle-btn')?.addEventListener('click', () => {
    coversState._landingBgHidden = !coversState._landingBgHidden;
    _persistLandingBgHiddenPref();
    _hideLandingCtxMenu();
  });
  document.addEventListener('click', e => {
    if (_landingCtxMenu && !_landingCtxMenu.contains(e.target)) _hideLandingCtxMenu();
  });

  // Landing bg drag handlers
  const _landingWrapper = document.getElementById('landing-wrapper');
  _landingWrapper?.addEventListener('mousedown', e => {
    if (e.button !== 0 || !coversState._landingBgCurrentKey || !_canDragLandingBg()) return;
    if (e.target.closest('button, a, input, textarea, select, label, .cover-thumb, .feed-entry, .feed-user-group, .feed-pinned-card, .feed-day-card, #app-banner')) return;
    coversState._landingBgDragging = true;
    coversState._landingBgDragDirty = false;
    e.preventDefault();
  });
  window.addEventListener('mousemove', e => {
    if (!coversState._landingBgDragging || !_canDragLandingBg()) return;
    coversState._landingBgPosY = Math.max(0, Math.min(100, coversState._landingBgPosY - e.movementY * 0.12));
    coversState._landingBgDragDirty = true;
    _applyLandingBgPosition();
  });
  window.addEventListener('mouseup', _finishLandingBgDrag);
  window.addEventListener('blur', _finishLandingBgDrag);
  _updateLandingBgDragUi();

}
