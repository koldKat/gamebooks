import { setViewingPt, setOnViewingPtChange } from '../core/state.js';
import { render, setOnTrailToggle, setOnChoicesRecorded, setAfterRenderFn } from '../play.js';
import { applyTranslations } from '../i18n.js';
import { initCharSheet, renderCharSheetDisplay } from '../play/charsheet.js';
import { initInventory, setExtraDisplayItemsProvider } from '../inventory.js';
import { initEquipment, getVisibleEquippedItems } from '../equipment.js';
import { savePrefs, _setPlayPanelCollapsed } from '../ui-helpers/prefs.js';
import { renderActiveBattleSim } from '../battlesim/loader.js';
import { initLiveRead, renderLiveRead } from '../reading/liveread.js';
import { initTooltip } from '../ui-helpers/tooltip.js';
import { _refreshInvDisplay } from './helpers.js';
import { initPlayShortcuts } from './play-shortcuts.js';

export function initPlayFeatures() {
  applyTranslations();
  initPlayShortcuts();

  initCharSheet();
  initInventory();
  initEquipment();
  initLiveRead();
  // Refresh reading after every render; navigation can change paths without changing viewingPt.
  setAfterRenderFn(renderLiveRead);
  setExtraDisplayItemsProvider(async () => await getVisibleEquippedItems());
  setOnViewingPtChange(() => {
    _refreshInvDisplay();
    renderCharSheetDisplay();
    renderActiveBattleSim();
    renderLiveRead();
  });
  initTooltip();

  // ── Legend collapse ──────────────────────────────────────────────
  {
    const legend = document.getElementById('legend');
    const header = document.getElementById('legend-header');
    if (localStorage.getItem('legendCollapsed') === '1') legend.classList.add('legend-collapsed');
    header.addEventListener('click', () => {
      _setPlayPanelCollapsed('legendCollapsed', !legend.classList.contains('legend-collapsed'));
    });
  }
  {
    const restorePlayXp = () => document.getElementById('play-xp-summary')?.classList.toggle(
      'play-xp-collapsed', localStorage.getItem('playXpCollapsed') === '1',
    );
    restorePlayXp();
    window.addEventListener('tracker-display-change', restorePlayXp);
    document.addEventListener('click', event => {
      if (!event.target.closest?.('#play-xp-header')) return;
      const panel = document.getElementById('play-xp-summary');
      _setPlayPanelCollapsed('playXpCollapsed', !panel?.classList.contains('play-xp-collapsed'));
    });
  }

  // ── Trail collapse prefs hook ────────────────────────────────────
  setOnTrailToggle(v => savePrefs({ trailCollapsed: v ? '1' : '0' }));

  // ── Choices-input onboarding pulse counter ────────────────────────
  setOnChoicesRecorded(n => savePrefs({ choicesRecordedCount: n }));

}
