// Display dates consistently regardless of the browser's locale. Keep raw
// timestamps and ISO dates for sorting, persistence and machine-readable data.
const formatters = new Map();

function dateParts(value, timeZone, includeTime, seconds) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const key = `${timeZone || ''}:${includeTime}:${seconds}`;
  if (!formatters.has(key)) {
    formatters.set(key, new Intl.DateTimeFormat('en-US', {
      day: '2-digit', month: 'short', year: 'numeric',
      ...(timeZone ? { timeZone } : {}),
      ...(includeTime ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}),
      ...(seconds ? { second: '2-digit' } : {}),
    }));
  }
  return Object.fromEntries(formatters.get(key).formatToParts(date).map(({ type, value }) => [type, value]));
}

export function formatDisplayDate(value, { timeZone } = {}) {
  const parts = dateParts(value, timeZone, false, false);
  return parts ? `${parts.day}-${parts.month.toLowerCase()}-${parts.year}` : 'Invalid Date';
}

export function formatDisplayDateTime(value, { timeZone, seconds = false } = {}) {
  const parts = dateParts(value, timeZone, true, seconds);
  if (!parts) return 'Invalid Date';
  const time = `${parts.hour}:${parts.minute}${seconds ? `:${parts.second}` : ''}`;
  return `${parts.day}-${parts.month.toLowerCase()}-${parts.year} ${time}`;
}
