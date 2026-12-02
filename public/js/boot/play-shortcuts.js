import { currentBookId } from '../core/state.js';
import { ALL_PANEL_OVERLAY_IDS, registerPanelShortcut, shortcutLabel } from '../core/util.js';
import { t } from '../i18n.js';
import { getTopDialog } from '../ui-helpers/dialog-escape.js';

export function initPlayShortcuts() {
  document.addEventListener('keydown', event => {
    if (event.code !== 'Space' || event.defaultPrevented || event.isComposing || event.repeat
        || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !currentBookId) return;
    const target = event.target;
    if (target.isContentEditable || target.closest?.(
      'input, textarea, select, button, a[href], summary, [role="button"], [role="checkbox"], [role="switch"]',
    )) return;
    if (target !== document.body && !target.closest?.('#main-screen')) return;
    const input = document.getElementById('choices-input');
    if (!input || input.disabled || !input.getClientRects().length || getTopDialog()) return;
    event.preventDefault();
    input.focus();
  }, true);

  for (const [key, buttonId, overlayId, closeId, label] of [
    ['P', 'party-btn', 'party-modal-overlay', 'party-modal-close', 'party.btn'],
    ['G', 'guide-btn', 'guide-modal-overlay', 'guide-modal-close', 'ctrl.guide'],
    ['N', 'notebook-btn', 'notebook-modal-overlay', 'notebook-modal-cancel', 'notes.notebook_title'],
  ]) {
    const button = document.getElementById(buttonId);
    button.innerHTML = shortcutLabel(t(label));
    button.setAttribute('aria-keyshortcuts', key);
    registerPanelShortcut(`Key${key}`, {
      getButton: () => button,
      getOverlay: () => document.getElementById(overlayId),
      otherOverlayIds: ALL_PANEL_OVERLAY_IDS.filter(id => id !== overlayId),
      open: () => button.click(),
      close: () => document.getElementById(closeId).click(),
      extraGuard: () => !!currentBookId && document.getElementById('main-screen')?.style.display !== 'none',
      capture: true,
    });
  }
}
