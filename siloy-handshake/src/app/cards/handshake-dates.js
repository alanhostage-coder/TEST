// UK date helpers for Siloy Handshake. Pure functions, unit tested in test.js.
export function lastSundayUTC(year, month) { // month 0-based
  const d = new Date(Date.UTC(year, month + 1, 0));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d;
}
export function isBST(utcMs) {
  const y = new Date(utcMs).getUTCFullYear();
  const start = lastSundayUTC(y, 2).getTime() + 3600e3;  // last Sun Mar 01:00 UTC
  const end = lastSundayUTC(y, 9).getTime() + 3600e3;    // last Sun Oct 01:00 UTC
  return utcMs >= start && utcMs < end;
}
export function ukToISODate(input) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(input || '').trim());
  if (!m) return null;
  const iso = m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  const d = new Date(iso + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}
// '2026-12-14' + '10:00' (UK wall clock) -> '2026-12-14T10:00:00+00:00'
export function ukWallClockToISO(isoDate, hhmm) {
  if (!isoDate || !/^\d{2}:\d{2}$/.test(String(hhmm))) return null;
  const naive = Date.parse(isoDate + 'T' + hhmm + ':00Z');
  if (!Number.isFinite(naive)) return null;
  const off = isBST(naive - 3600e3) ? '+01:00' : '+00:00';
  return isoDate + 'T' + hhmm + ':00' + off;
}
export function ukDateLabel(ms) {
  const bst = isBST(ms);
  const d = new Date(ms + (bst ? 3600e3 : 0));
  const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const hh = String(d.getUTCHours()).padStart(2, '0'), mm = String(d.getUTCMinutes()).padStart(2, '0');
  return days[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + months[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' + hh + ':' + mm;
}
export function ukDayKey(ms) {
  return new Date(ms + (isBST(ms) ? 3600e3 : 0)).toISOString().slice(0, 10);
}
export function ukFormat(isoDate) {
  const [y, m, d] = isoDate.split('-'); return d + '/' + m + '/' + y;
}
export function addDaysUK(nowMs, days) {
  const key = ukDayKey(nowMs);
  const d = new Date(key + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + days);
  return ukFormat(d.toISOString().slice(0, 10));
}
export function nextMondayUK(nowMs) {
  const d = new Date(ukDayKey(nowMs) + 'T00:00:00Z');
  const add = ((8 - d.getUTCDay()) % 7) || 7;
  d.setUTCDate(d.getUTCDate() + add);
  return ukFormat(d.toISOString().slice(0, 10));
}
export function ukHHMM(ms) {
  const d = new Date(ms + (isBST(ms) ? 3600e3 : 0));
  return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
}
// Move a call to another UK day, keeping its UK time of day.
export function moveCallISO(currentMs, newUkDate) {
  return ukWallClockToISO(ukToISODate(newUkDate), ukHHMM(currentMs));
}
