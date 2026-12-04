import { getToken, getUsername } from '../core/state.js';

let simplified = false;
let initialized = false;
const mountedPanels = new Map();

export function isTrackerSimplified() {
  return simplified;
}

function syncPanels() {
  for (const template of document.querySelectorAll('template[data-tracker-panel]')) {
    if (simplified || (template.dataset.trackerPanel === 'lucky-coin' && !getToken())) {
      mountedPanels.get(template)?.forEach(node => node.remove());
      mountedPanels.delete(template);
    } else if (!mountedPanels.has(template)) {
      const panel = template.content.cloneNode(true);
      mountedPanels.set(template, [...panel.childNodes]);
      template.after(panel);
    }
  }
}

export function applyTrackerDisplayPreference(value) {
  const next = value === '1';
  const changed = next !== simplified;
  simplified = next;
  const checkbox = document.getElementById('simplify-tracker-cb');
  if (checkbox) checkbox.checked = next;
  if (changed) {
    if (initialized) syncPanels();
    window.dispatchEvent(new Event('tracker-display-change'));
  }
}

function restoreCachedTrackerDisplay() {
  const wasSimplified = simplified;
  let value;
  if (getToken()) {
    try { value = JSON.parse(localStorage.getItem(`ui_prefs_v1:${getUsername()}`) || '{}')?.simplifyTracker; }
    catch {}
  }
  applyTrackerDisplayPreference(value);
  if (initialized && wasSimplified === simplified) syncPanels();
}

export function initTrackerDisplay() {
  restoreCachedTrackerDisplay();
  initialized = true;
  syncPanels();
}

export function initTrackerDisplaySetting(savePrefs) {
  document.getElementById('simplify-tracker-cb')?.addEventListener('change', ({ target }) => {
    const value = target.checked ? '1' : '0';
    applyTrackerDisplayPreference(value);
    savePrefs({ simplifyTracker: value });
  });
}

window.addEventListener('auth-token-change', restoreCachedTrackerDisplay);
window.addEventListener('username-change', restoreCachedTrackerDisplay);
window.addEventListener('storage', ({ key }) => {
  if (key === null || key === 'gamebook_auth_token' || key === `ui_prefs_v1:${getUsername()}`) restoreCachedTrackerDisplay();
});
