import { getToken } from '../core/state.js';

let fallbackEnabled = true;
let guestEnabled = true;

export function seasonalEventsEnabled() {
  if (!getToken()) return guestEnabled;
  try { return localStorage.getItem('seasonal-events') !== '0'; }
  catch { return fallbackEnabled; }
}

export function syncSeasonalEventSetting() {
  const checkbox = document.getElementById('seasonal-events-cb');
  if (checkbox) checkbox.checked = !seasonalEventsEnabled();
}

export function applySeasonalEventsPreference(value) {
  const enabled = value !== '0';
  if (getToken()) {
    fallbackEnabled = enabled;
    try { localStorage.setItem('seasonal-events', enabled ? '1' : '0'); } catch {}
  } else {
    guestEnabled = enabled;
  }
  syncSeasonalEventSetting();
  window.dispatchEvent(new Event('seasonal-events-change'));
}

export function initSeasonalEventSettings(savePrefs) {
  syncSeasonalEventSetting();
  document.getElementById('seasonal-events-cb')?.addEventListener('change', event => {
    const value = event.target.checked ? '0' : '1';
    applySeasonalEventsPreference(value);
    savePrefs({ seasonalEvents: value });
  });
}
