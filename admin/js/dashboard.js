// Dashboard statistics, tools, and live resource monitoring.

import { api, fmtBytes, fmtDuration, esc, showAlert, showConfirm, flashSaved } from './core.js';
import { loadUsers, loadBooks } from './users-books.js';
import { formatStatCount } from '/js/core/format-stat-count.js';

const tabLoaders = { users: loadUsers, books: loadBooks };
const tabRequests = new Map();
export function registerTabLoaders(loaders) { Object.assign(tabLoaders, loaders); }
export function loadActiveTab({ background = false } = {}) {
  const tab = document.querySelector('.tab-btn.active')?.dataset.tab || 'users';
  const loader = background && tab === 'tools' ? loadBackups : tabLoaders[tab];
  if (!loader) return Promise.resolve();
  if (!tabRequests.has(tab)) tabRequests.set(tab, Promise.resolve().then(loader).finally(() => tabRequests.delete(tab)));
  return tabRequests.get(tab);
}
export function loadAll(options) { return Promise.all([loadStats(), loadAdminGc(), loadActiveTab(options)]); }

// ── Main view - Stats ─────────────────────────────────────────────────────────

const fmtN = formatStatCount;

function applyCodeStats(d) {
  const count = value => value == null ? '-' : fmtN(value);
  const values = {
    's-code-size': d.codeBytes == null ? '-' : fmtBytes(d.codeBytes),
    's-code-lines': count(d.linesOfCode),
    's-lines-frontend': count(d.linesOfCodeBreakdown?.frontend),
    's-lines-backend': count(d.linesOfCodeBreakdown?.backend),
    's-lines-sims': count(d.linesOfCodeBreakdown?.battleSims),
    's-js-modules': count(d.jsModules),
    's-modules-frontend': count(d.jsModulesBreakdown?.frontend),
    's-modules-backend': count(d.jsModulesBreakdown?.backend),
    's-modules-sims': count(d.jsModulesBreakdown?.battleSims),
    's-modules-tests': count(d.jsModulesBreakdown?.tests),
  };
  for (const [id, value] of Object.entries(values)) document.getElementById(id).textContent = value;
}

function applyStats(d) {
  document.getElementById('s-users').textContent      = fmtN(d.users);
  document.getElementById('s-books').textContent       = fmtN(d.books);
  document.getElementById('s-anthologies').textContent = fmtN(d.anthologies);
  document.getElementById('s-series').textContent      = fmtN(d.series);
  document.getElementById('s-pdfs').textContent        = fmtN(d.pdfCount);
  document.getElementById('s-sessions').textContent   = fmtN(d.sessions);
  document.getElementById('s-mapped').textContent     = fmtN(d.mappedSections);
  document.getElementById('s-discovered').textContent = fmtN(d.discoveredSections);
  document.getElementById('s-pts-active').textContent = fmtN(d.activePlaythroughs);
  document.getElementById('s-pts-total').textContent  = fmtN(d.playthroughs);
  document.getElementById('s-wins').textContent         = fmtN(d.wins);
  document.getElementById('s-deaths').textContent       = fmtN(d.deaths);
  document.getElementById('s-dbsize').textContent       = fmtBytes(d.dbSize);
  document.getElementById('s-coins-earned').textContent = fmtN(d.totalCoinsEarned);
  document.getElementById('s-coins-avail').textContent  = fmtN(d.totalCoinsAvailable);
  document.getElementById('s-coins-spent').textContent   = fmtN(d.totalCoinsSpent);
  document.getElementById('s-shop-purchases').textContent = fmtN(d.totalUpgrades);
  document.getElementById('s-lucky-gc-generated').textContent = (Number(d.luckyGcGenerated) || 0).toLocaleString('en-US');
  document.getElementById('s-lucky-gc-claimed').textContent   = (Number(d.luckyGcClaimed) || 0).toLocaleString('en-US');
  const extraMetrics = {
    's-online': d.onlineUsers, 's-active-1h': d.activeUsers1h, 's-active-24h': d.activeUsers24h, 's-new-7d': d.newUsers7d, 's-new-30d': d.newUsers30d,
    's-playable-books': d.playableBooks, 's-reading-books': d.readingBooks,
    's-total-sections': d.totalSections, 's-battle-sims': d.battleSims,
    's-pts-finished': d.finishedPlaythroughs, 's-public-runs': d.publicRuns,
    's-battles-fought': d.battlesFought, 's-battles-won': d.battlesWon, 's-battles-lost': d.battlesLost,
    's-bronze-avail': d.bronzeAvailable, 's-silver-avail': d.silverAvailable, 's-gold-held': d.totalCoinsAvailable,
    's-diamonds-earned': d.diamondsEarned, 's-diamonds-avail': d.diamondsAvailable,
    's-diamonds-sold': d.diamondsSold, 's-diamonds-bought': d.diamondsBought,
    's-lucky-diamonds': d.luckyDiamondsEarned, 's-diamond-stock': d.marketDiamonds,
    's-rubies-earned': d.rubiesEarned, 's-rubies-avail': d.rubiesAvailable,
    's-rubies-sold': d.rubiesSold, 's-rubies-bought': d.rubiesBought,
    's-ruby-stock': d.marketRubies, 's-rubies-generated': d.marketRubiesGenerated, 's-ruby-rate': d.rubyRate,
    's-lucky-rubies': d.luckyRubiesEarned,
    's-market-diamonds-mined': d.marketDiamondsMined,
    's-emeralds-earned':d.emeraldsEarned,'s-emeralds-avail':d.emeraldsAvailable,'s-emeralds-sold':d.emeraldsSold,'s-emeralds-bought':d.emeraldsBought,'s-emerald-stock':d.marketEmeralds,'s-emerald-rate':d.emeraldRate,'s-emeralds-mined':d.marketEmeraldsMined,
  };
  for (const [id, value] of Object.entries(extraMetrics)) document.getElementById(id).textContent = value == null ? '-' : fmtN(value);
  document.getElementById('s-battle-win-rate').textContent = fmtN(d.battleWinRate) + '%';
  document.getElementById('s-uptime-pct').textContent    = d.uptimePct != null ? d.uptimePct.toFixed(2) + '%' : '-';
  document.getElementById('s-downtime').textContent      = fmtDuration(d.totalDowntimeS);
  applyCodeStats(d.codeStats || {});
  const badge = document.getElementById('feedback-unread-badge');
  badge.textContent   = d.feedbackUnread > 0 ? String(d.feedbackUnread) : '';
  badge.style.display = d.feedbackUnread > 0 ? '' : 'none';
}

export async function loadStats() {
  try { applyStats(await api('GET', '/api/admin/stats')); }
  catch (e) { console.error('Stats:', e); }
}

export async function loadAdminGc() {
  try {
    const s = await api('GET', '/api/admin/gc-supply');
    document.getElementById('s-admin-gc-earned').textContent = fmtN(s.earned);
    document.getElementById('s-admin-gc-avail').textContent  = fmtN(s.available);
    document.getElementById('s-reading-gold').textContent = fmtN(s.readingPurchases);
  } catch (e) { console.error('Admin GC:', e); }
}

document.getElementById('vacuum-btn').addEventListener('click', () => {
  showConfirm(
    'Vacuum the database? This rebuilds the file and reclaims unused space. The server will be briefly busy.',
    async () => {
      const btn = document.getElementById('vacuum-btn');
      btn.disabled = true;
      btn.textContent = 'Vacuuming…';
      try {
        applyStats(await api('POST', '/api/admin/vacuum'));
      } catch (e) {
        console.error('Vacuum:', e);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Vacuum Database';
      }
    },
    { label: 'Vacuum', variant: 'warn' },
  );
});

// ── Tools tab ──────────────────────────────────────────────────────────────────

function _applyMaintenanceToggle(on) {
  const cb = document.getElementById('maintenance-toggle');
  const lbl = document.getElementById('maintenance-label');
  cb.checked = on;
  cb.style.background = on ? '#dc2626' : '#374151';
  lbl.textContent = on ? 'ON - site is down for visitors' : 'Off';
  lbl.style.color = on ? '#f87171' : '#d1d5db';
}

export async function loadTools() {
  try {
    const s = await api('GET', '/api/admin/settings');
    document.getElementById('tools-version-input').value = s.app_version          ?? '';
    document.getElementById('tools-reading-threshold').value = s.reading_paid_user_threshold ?? 482;
    document.getElementById('tools-notepad').value       = s.notepad              ?? '';
    document.getElementById('tools-size-ignore').value   = s.size_ignore_patterns ?? '';
    document.getElementById('smtp-host').value           = s.smtp_host   ?? '';
    document.getElementById('smtp-port').value           = s.smtp_port   ?? '465';
    document.getElementById('smtp-user').value           = s.smtp_user   ?? '';
    document.getElementById('smtp-from').value           = s.smtp_from   ?? '';
    document.getElementById('smtp-app-url').value        = s.app_url     ?? '';
    document.getElementById('smtp-secure').checked       = s.smtp_secure === 'true';
    document.getElementById('smtp-pass-hint').textContent = s.smtp_pass_set ? '(set)' : '(not set)';
    const statusEl = document.getElementById('smtp-status');
    statusEl.textContent  = s.smtp_active ? 'active' : 'not configured';
    statusEl.style.color  = s.smtp_active ? '#6ee7b7' : '#6b7280';
    statusEl.style.background = s.smtp_active ? '#064e3b' : '#1f2937';
    _applyMaintenanceToggle(!!s.maintenance_mode);
  } catch (e) { console.error('Tools:', e); }
  await Promise.all([loadXpConfig(), loadBackups(), loadBulkGiftPreview()]);
}

let _bulkGiftGeneration = 0;
let _bulkGiftPending = null;
async function bulkGiftApi(method, path, body) {
  const response = await fetch(path, { method, ...(body ? {
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  } : {}) });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Could not process the gift.');
  return data;
}
async function loadBulkGiftPreview() {
  const generation = ++_bulkGiftGeneration;
  const rate = Number(document.getElementById('bulk-gc-rate').value);
  const status = document.getElementById('bulk-gc-preview');
  if (!Number.isSafeInteger(rate) || rate < 1) {
    status.textContent = 'Enter a positive whole number of GC per level.';
    return null;
  }
  try {
    const plan = await bulkGiftApi('GET', `/api/admin/gift-gc-all?coinsPerLevel=${rate}`);
    if (generation !== _bulkGiftGeneration) return null;
    status.textContent = `${plan.recipients.toLocaleString()} recipients · ${plan.total.toLocaleString()} GC total · ${plan.available.toLocaleString()} GC in the admin pool`;
    return plan;
  } catch (error) { if (generation === _bulkGiftGeneration) status.textContent = error.message; return null; }
}
document.getElementById('bulk-gc-rate').addEventListener('input', () => {
  ++_bulkGiftGeneration;
  document.getElementById('bulk-gc-preview').textContent = 'Review the gift to update the total.';
});
for (const [id, delta] of [['bulk-gc-minus', -1], ['bulk-gc-plus', 1]]) {
  document.getElementById(id).addEventListener('click', () => {
    const input = document.getElementById('bulk-gc-rate');
    input.value = Math.max(1, (Number(input.value) || 1) + delta);
    loadBulkGiftPreview();
  });
}
document.getElementById('bulk-gc-review').addEventListener('click', async () => {
  const button = document.getElementById('bulk-gc-review');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const plan = await loadBulkGiftPreview();
    if (!plan) return;
    if (!plan.recipients) return showAlert('There are no players above level 0 to receive this gift.');
    if (plan.total > plan.available) return showAlert(`This gift needs ${plan.total.toLocaleString()} GC; the admin pool has ${plan.available.toLocaleString()} GC.`);
    const message = document.getElementById('bulk-gc-message').value.trim();
    const details = { coinsPerLevel: plan.coinsPerLevel, previewHash: plan.previewHash, message };
    const signature = JSON.stringify(details);
    if (_bulkGiftPending?.signature !== signature) _bulkGiftPending = { signature, ...details, requestId: crypto.randomUUID() };
    const { signature: ignored, ...payload } = _bulkGiftPending;
    showConfirm(`Gift ${plan.total.toLocaleString()} GC from the admin pool to ${plan.recipients.toLocaleString()} accounts (${plan.coinsPerLevel} GC per level)?${message ? '\n\nMessage: ' + message : ''}`, async () => {
      button.disabled = true;
      try {
        const result = await bulkGiftApi('POST', '/api/admin/gift-gc-all', payload);
        _bulkGiftPending = null;
        document.getElementById('bulk-gc-message').value = '';
        await loadBulkGiftPreview();
        document.getElementById('bulk-gc-preview').textContent = `Gifted ${result.total.toLocaleString()} GC to ${result.recipients.toLocaleString()} accounts. ${result.available.toLocaleString()} GC remains in the admin pool.`;
        loadAdminGc();
      } catch (error) { showAlert(error.message); }
      finally { button.disabled = false; }
    }, { label: 'Gift everyone', variant: '' });
  } finally { button.disabled = false; }
});

let _xpConfigData = [];
async function loadXpConfig() {
  try {
    const { config } = await api('GET', '/api/admin/xp-config');
    _xpConfigData = config;
    const table = document.getElementById('xp-config-table');
    table.replaceChildren();
    for (const row of config) {
      const card = document.createElement('div');
      card.className = 'xp-config-row';
      const label = document.createElement('div');
      label.className = 'xp-config-name';
      const name = row.event.replaceAll('_', ' ').replace(/\bow\b/g, 'open world').replace(/^./, c => c.toUpperCase());
      label.textContent = name;
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.step = 'any';
      input.setAttribute('aria-label', `${name} XP amount`);
      input.value = row.amount;
      input.dataset.event = row.event;
      const stepper = document.createElement('div');
      stepper.className = 'xp-config-stepper';
      for (const delta of [-1, 1]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn';
        button.textContent = delta < 0 ? '-' : '+';
        button.setAttribute('aria-label', `${delta < 0 ? 'Decrease' : 'Increase'} ${name} XP`);
        button.addEventListener('click', () => {
          const amount = Number(input.value);
          if (!Number.isFinite(amount)) return;
          input.value = Math.max(0, Math.round((amount + delta) * 1e6) / 1e6);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        if (delta < 0) stepper.appendChild(button);
        else stepper.append(input, button);
      }
      card.append(label, stepper);
      table.appendChild(card);
    }
  } catch (e) { console.error('XP config:', e); }
}

async function loadBackups() {
  const emptyEl = document.getElementById('backups-empty');
  const listEl  = document.getElementById('backups-list');
  const totalEl = document.getElementById('backups-total');
  try {
    const backups = await api('GET', '/api/admin/backups');
    const selected = new Set([...listEl.querySelectorAll('input:checked')].map(input => input.dataset.rel));
    listEl.replaceChildren();
    if (!backups.length) {
      emptyEl.style.display = '';
      emptyEl.textContent = 'No backup files found.';
      totalEl.textContent = '';
      _updateBackupDeleteBtn();
      return;
    }
    emptyEl.style.display = 'none';
    const totalBytes = backups.reduce((s, b) => s + b.size, 0);
    totalEl.textContent = `${backups.length} file${backups.length !== 1 ? 's' : ''} - ${fmtBytes(totalBytes)} total`;
    listEl.innerHTML = backups.map(b => `
      <div style="display:flex;align-items:center;gap:0.65rem;padding:0.38rem 0;border-bottom:1px solid #111827">
        <input type="checkbox" data-rel="${esc(b.rel)}" style="flex-shrink:0;cursor:pointer;accent-color:#f5a623;width:14px;height:14px">
        <div style="flex:1;min-width:0">
          <div style="font-size:0.85rem;color:#d1d5db;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(b.name)}</div>
          <div style="font-size:0.7rem;color:#4b5563;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(b.rel)}</div>
        </div>
        <div style="font-size:0.8rem;color:#6b7280;flex-shrink:0;font-variant-numeric:tabular-nums">${fmtBytes(b.size)}</div>
      </div>`).join('');
    listEl.querySelectorAll('input[type=checkbox]').forEach(cb => {
      cb.checked = selected.has(cb.dataset.rel);
      cb.addEventListener('change', _updateBackupDeleteBtn);
    });
    _updateBackupDeleteBtn();
  } catch (e) {
    if (!listEl.children.length) {
      emptyEl.style.display = '';
      emptyEl.textContent = 'Error loading backups.';
    }
    console.error('Backups:', e);
  }
}

function _updateBackupDeleteBtn() {
  const n   = document.querySelectorAll('#backups-list input[type=checkbox]:checked').length;
  const btn = document.getElementById('backups-delete-btn');
  btn.disabled    = n === 0;
  btn.textContent = n > 0 ? `Delete selected (${n})` : 'Delete selected';
}

let appSizeInFlight = false;
export async function loadAppSize() {
  if (appSizeInFlight) return;
  appSizeInFlight = true;
  try {
    const { bytes } = await api('GET', '/api/admin/appsize');
    document.getElementById('s-appsize').textContent = bytes === null ? '-' : fmtBytes(bytes);
  } catch (e) {
    console.error('App size:', e);
  } finally {
    appSizeInFlight = false;
  }
}

// Reuse the in-flight request so the one-second poll cannot pile up.
let _loadLiveInFlight = false;
export async function loadLive() {
  if (_loadLiveInFlight) return;
  _loadLiveInFlight = true;
  try {
    const d = await api('GET', '/api/admin/live');
    document.getElementById('s-heap-used').textContent  = fmtBytes(d.heapUsed);
    document.getElementById('s-heap-total').textContent = fmtBytes(d.heapTotal);
    document.getElementById('s-rss').textContent        = fmtBytes(d.rss);
    document.getElementById('s-cpu').textContent             = d.cpuPct.toFixed(1) + '%';
    document.getElementById('s-session-uptime').textContent  = fmtDuration(d.sessionUptime);
    document.getElementById('s-app-age').textContent         = fmtDuration(d.appAge);
    document.getElementById('s-traffic-in').textContent  = fmtBytes(d.trafficIn);
    document.getElementById('s-traffic-out').textContent = fmtBytes(d.trafficOut);
  } catch (e) { console.error('Live:', e); } finally { _loadLiveInFlight = false; }
}

document.getElementById('smtp-save-btn').addEventListener('click', async () => {
  const btn = document.getElementById('smtp-save-btn');
  btn.disabled = true;
  try {
    const fields = [
      { key: 'smtp_host',   id: 'smtp-host' },
      { key: 'smtp_port',   id: 'smtp-port' },
      { key: 'smtp_user',   id: 'smtp-user' },
      { key: 'smtp_from',   id: 'smtp-from' },
      { key: 'smtp_pass',   id: 'smtp-pass' },
      { key: 'app_url',     id: 'smtp-app-url' },
    ];
    for (const f of fields)
      await api('POST', '/api/admin/settings', { key: f.key, value: document.getElementById(f.id).value });
    await api('POST', '/api/admin/settings', { key: 'smtp_secure', value: document.getElementById('smtp-secure').checked ? 'true' : 'false' });
    document.getElementById('smtp-pass').value = '';
    flashSaved(document.getElementById('smtp-saved'));
    await loadTools();
  } catch (e) { showAlert('Failed to save SMTP settings.'); }
  btn.disabled = false;
});

document.getElementById('smtp-test-btn').addEventListener('click', async () => {
  const btn = document.getElementById('smtp-test-btn');
  const resultEl = document.getElementById('smtp-test-result');
  btn.disabled = true;
  resultEl.textContent = 'Sending…';
  resultEl.style.color = '#9ca3af';
  try {
    await api('POST', '/api/admin/smtp/test', {});
    resultEl.textContent = 'Test email sent ✓';
    resultEl.style.color = '#6ee7b7';
  } catch (e) {
    resultEl.textContent = e.message || 'Failed';
    resultEl.style.color = '#f87171';
  }
  btn.disabled = false;
});

document.getElementById('maintenance-toggle').addEventListener('change', async function() {
  const on = this.checked;
  _applyMaintenanceToggle(on);
  try {
    await api('POST', '/api/admin/settings', { key: 'maintenance_mode', value: on ? '1' : '0' });
    flashSaved(document.getElementById('maintenance-saved'));
  } catch (e) { showAlert('Failed to save maintenance mode.'); _applyMaintenanceToggle(!on); }
});

document.getElementById('tools-version-save').addEventListener('click', async () => {
  const btn = document.getElementById('tools-version-save');
  const val = document.getElementById('tools-version-input').value.trim();
  btn.disabled = true;
  try {
    await api('POST', '/api/admin/settings', { key: 'app_version', value: val });
    flashSaved(document.getElementById('tools-version-saved'));
  } catch (e) { showAlert('Failed to save version.'); }
  btn.disabled = false;
});

document.getElementById('xp-config-save').addEventListener('click', async () => {
  const btn = document.getElementById('xp-config-save');
  if (btn.disabled) return;
  const inputs = [...document.querySelectorAll('#xp-config-table input[data-event]')];
  const changes = [];
  for (const input of inputs) {
    const amount = Number(input.value);
    if (input.value.trim() === '' || !Number.isFinite(amount) || amount < 0) {
      showAlert(`Enter a valid non-negative XP amount for ${input.dataset.event}.`);
      input.focus();
      return;
    }
    const row = _xpConfigData.find(row => row.event === input.dataset.event);
    if (row && amount !== Number(row.amount)) changes.push({ row, amount });
  }
  const controls = [...document.querySelectorAll('#xp-config-table input, #xp-config-table button')];
  btn.disabled = true;
  controls.forEach(control => { control.disabled = true; });
  try {
    for (const { row, amount } of changes) {
      await api('POST', '/api/admin/xp-config', { event: row.event, amount });
      row.amount = amount;
    }
    flashSaved(document.getElementById('xp-config-saved'));
  } catch (e) { showAlert('Some XP changes could not be saved. Saved changes remain applied; retry to save the rest.'); }
  finally {
    btn.disabled = false;
    controls.forEach(control => { control.disabled = false; });
  }
});

document.getElementById('tools-reading-save').addEventListener('click', async () => {
  const button = document.getElementById('tools-reading-save');
  const value = document.getElementById('tools-reading-threshold').value.trim();
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) return showAlert('Enter a whole number of registered users.');
  button.disabled = true;
  try {
    await api('POST', '/api/admin/settings', { key: 'reading_paid_user_threshold', value });
    flashSaved(document.getElementById('tools-reading-saved'));
  } catch (_) { showAlert('Failed to save the reading threshold.'); }
  finally { button.disabled = false; }
});

document.getElementById('tools-notepad-save').addEventListener('click', async () => {
  const btn = document.getElementById('tools-notepad-save');
  const val = document.getElementById('tools-notepad').value;
  btn.disabled = true;
  try {
    await api('POST', '/api/admin/settings', { key: 'notepad', value: val });
    flashSaved(document.getElementById('tools-notepad-saved'));
  } catch (e) { showAlert('Failed to save notepad.'); }
  btn.disabled = false;
});

let _backupsAllSelected = false;
document.getElementById('backups-select-all').addEventListener('click', () => {
  _backupsAllSelected = !_backupsAllSelected;
  document.querySelectorAll('#backups-list input[type=checkbox]').forEach(cb => {
    cb.checked = _backupsAllSelected;
  });
  document.getElementById('backups-select-all').textContent = _backupsAllSelected ? 'Deselect all' : 'Select all';
  _updateBackupDeleteBtn();
});

document.getElementById('backups-delete-btn').addEventListener('click', () => {
  const paths = [...document.querySelectorAll('#backups-list input[type=checkbox]:checked')]
    .map(cb => cb.dataset.rel);
  if (!paths.length) return;
  showConfirm(
    `Delete ${paths.length} backup file${paths.length !== 1 ? 's' : ''}? This cannot be undone.`,
    async () => {
      try {
        await api('DELETE', '/api/admin/backups', { paths });
        _backupsAllSelected = false;
        await loadBackups();
      } catch (e) { showAlert('Failed to delete backups.'); }
    },
    { label: 'Delete', variant: 'danger' },
  );
});

document.getElementById('tools-size-ignore-save').addEventListener('click', async () => {
  const btn = document.getElementById('tools-size-ignore-save');
  const val = document.getElementById('tools-size-ignore').value;
  btn.disabled = true;
  try {
    await api('POST', '/api/admin/settings', { key: 'size_ignore_patterns', value: val });
    flashSaved(document.getElementById('tools-size-ignore-saved'));
  } catch (e) { showAlert('Failed to save patterns.'); }
  btn.disabled = false;
});
