// Display helpers. Times are milliseconds; dates are epoch milliseconds.

export function formatTime(ms) {
  if (!ms || ms <= 0) return '00:00.000';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function formatDate(ms, locale) {
  if (!ms) return '—';
  return new Date(ms).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
}

export function formatMoney(amount, locale) {
  return `$${Number(amount || 0).toLocaleString(locale)}`;
}

export function formatDistance(meters, locale) {
  if (!meters) return '0 m';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toLocaleString(locale, { maximumFractionDigits: 2 })} km`;
}

const pad = (n) => String(n).padStart(2, '0');

/** Epoch ms → value for <input type="datetime-local"> (local time). */
export function toLocalInput(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** <input type="datetime-local"> value → epoch ms (local time), or null when empty / invalid. */
export function fromLocalInput(value) {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/** Sum of cashprize lines, ignoring incomplete ones. */
export function cashprizeTotal(lines) {
  return (lines || []).reduce((sum, l) => sum + (parseInt(l.amount, 10) > 0 ? parseInt(l.amount, 10) : 0), 0);
}
