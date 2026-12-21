export const EMERALD_SVG = '<svg class="emerald-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2h8l3 4-7 8L1 6z" fill="#86efac" stroke="#4ade80" stroke-linejoin="round"/><path d="M1 6h14M4 2l4 12 4-12M4 2l4 4 4-4" fill="none" stroke="#15803d" stroke-linejoin="round"/></svg>';

export function updateEmeraldsDisplay(balance, data) {
  const el = document.getElementById('emeralds-display');
  if (!el) return;
  const visible = Number.isSafeInteger(balance) && balance >= 0;
  el.hidden = !visible;
  if (!visible) {
    el.textContent = '';
    el.removeAttribute('aria-label');
    el.dataset.tooltip = 'Black Market: Emeralds';
    return;
  }
  const formatted = balance.toLocaleString();
  el.innerHTML = `${EMERALD_SVG} ${formatted}`;
  el.setAttribute('aria-label', `Black Market, ${formatted} emeralds`);
  el.dataset.tooltip = Number.isSafeInteger(data?.emeraldExchangeRate)
    ? `Black Market: 1 emerald = ${data.emeraldExchangeRate.toLocaleString()} GC`
    : 'Black Market: Emeralds';
}
