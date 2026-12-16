// Pure helpers for parsing, validation and display. No DOM, no store access.
// XP, levels, quests and stock projections are never computed here: they come from the store.

export const LEVEL_SPAN = 500; // display only: width of the level bar (contract: levelXP is the remainder of /500)

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const MONTHS = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];

export const weekdayShort = n => WEEKDAYS[n - 1] ?? '';
export const weekdayLong = n => WEEKDAYS_LONG[n - 1] ?? '';

/** Parse a local ISO day 'YYYY-MM-DD' into a local Date at noon (DST-safe). */
export function parseDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], 12);
  return d.getMonth() === +m[2] - 1 ? d : null;
}
export function toDay(date) {
  const p = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
export function addDays(iso, n) {
  const d = parseDay(iso); d.setDate(d.getDate() + n); return toDay(d);
}
/** ISO weekday 1=Monday … 7=Sunday */
export function isoWeekday(iso) { const d = parseDay(iso); return ((d.getDay() + 6) % 7) + 1; }
export function mondayOf(iso) { return addDays(iso, 1 - isoWeekday(iso)); }
export function nowTime(date = new Date()) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
export function formatDay(iso, {weekday = true} = {}) {
  const d = parseDay(iso); if (!d) return '—';
  const base = `${d.getDate()}. ${MONTHS[d.getMonth()]}`;
  return weekday ? `${weekdayLong(isoWeekday(iso))}, ${base}` : base;
}
export function relativeDayLabel(iso, today) {
  if (iso === today) return 'Heute';
  if (iso === addDays(today, -1)) return 'Gestern';
  return formatDay(iso);
}

/** Positive whole number from user text. Accepts '500', ' 500 '. Rejects decimals, signs, empty. */
export function parsePositiveInt(text, max) {
  const t = String(text ?? '').trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isSafeInteger(n) || n <= 0 || (max != null && n > max)) return null;
  return n;
}

/** Litres as typed by a person ('2,5', '2.5', '2') → whole millilitres, or null. */
export function parseLitresToMl(text) {
  const t = String(text ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return null;
  const [i, f = ''] = t.split('.');
  const ml = Number(i) * 1000 + Number(f.padEnd(3, '0'));
  return ml > 0 && ml <= 99999 ? ml : null;
}

/**
 * Decimal text with comma or dot → canonical decimal string with dot and ≤3 decimals,
 * as the contract requires for stock and kg values. Returns null if invalid.
 * {allowZero, integer} restrict further.
 */
export function parseDecimal(text, {allowZero = false, integer = false, max = 99999} = {}) {
  const t = String(text ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d{1,3})?$/.test(t)) return null;
  if (integer && t.includes('.')) return null;
  const [i, f = ''] = t.split('.');
  const thousandths = Number(i) * 1000 + Number(f.padEnd(3, '0'));
  if (!allowZero && thousandths === 0) return null;
  if (thousandths > max * 1000) return null;
  const frac = String(thousandths % 1000).padStart(3, '0').replace(/0+$/, '');
  return `${Math.floor(thousandths / 1000)}${frac ? '.' + frac : ''}`;
}

/** Pain value 0–10 or empty. Returns {ok, value} where value null means "unknown". */
export function parsePain(text) {
  const t = String(text ?? '').trim();
  if (t === '') return {ok: true, value: null};
  if (!/^\d{1,2}$/.test(t)) return {ok: false};
  const n = Number(t);
  return n <= 10 ? {ok: true, value: n} : {ok: false};
}

export function isTime(text) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(text ?? '')); }

/** German number display: 1500 → '1.500', '10.5' → '10,5'. */
export function num(value) {
  if (value == null || value === '') return '—';
  if (typeof value === 'string') {
    const [i, f] = value.split('.');
    return Number(i).toLocaleString('de-DE') + (f ? ',' + f : '');
  }
  return Number(value).toLocaleString('de-DE');
}
export function litres(ml) {
  if (ml == null) return '—';
  if (ml === 0) return '0 L';
  return (ml / 1000).toLocaleString('de-DE', {minimumFractionDigits: 1, maximumFractionDigits: 3}) + ' L';
}
export function unitLabel(unit, amount) {
  if (unit === 'Kapsel') return amount === '1' || amount === 1 ? 'Kapsel' : 'Kapseln';
  if (unit === 'Tablette') return amount === '1' || amount === 1 ? 'Tablette' : 'Tabletten';
  return unit ?? '';
}
/** Ratio for a progress bar, clamped to 0..1. Real values stay visible next to it. */
export function ratio(value, goal) {
  if (!goal || value == null) return 0;
  return Math.max(0, Math.min(1, value / goal));
}

export function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const ERROR_TEXT = {
  INVALID: 'Diese Eingabe ist nicht gültig. Bitte prüfen.',
  FUTURE: 'Für zukünftige Tage kann nichts eingetragen werden.',
  CONFLICT: 'Die Daten wurden inzwischen woanders geändert. Bitte prüfen und erneut speichern.',
  STORAGE: 'Nicht gespeichert. Deine Eingabe ist noch da – bitte erneut versuchen.',
  CORRUPT: 'Die gespeicherten Daten sind beschädigt. Bitte Rohdaten sichern und prüfen.',
  EXPIRED: 'Rückgängig ist nicht mehr möglich. Bitte im Verlauf korrigieren.',
  STOCK_LOW: 'Nicht genug Vorrat erfasst. Bitte Bestand zählen oder als unbekannt markieren.',
  AUTH: 'Anmeldung fehlgeschlagen. Bitte E-Mail und Passwort prüfen.',
  EMAIL_UNCONFIRMED: 'Bitte bestätige zuerst deine E-Mail-Adresse. Prüfe auch den Spamordner und melde dich danach an.',
  NETWORK: 'Keine Verbindung. Nichts wurde gespeichert – bitte erneut versuchen.',
  CONFIG: 'Die App ist nicht richtig eingerichtet. Bitte Konfiguration prüfen.',
  FORBIDDEN: 'Kein Zugriff auf diese Daten.'
};
export const errorText = code => ERROR_TEXT[code] ?? `Unbekannter Fehler (${code ?? '—'}). Nichts als gespeichert anzeigen.`;

export const PHASE_TEXT = {
  loading: 'Lädt …',
  ready: 'Gespeichert',
  saving: 'Wird gespeichert …',
  offline: 'Offline – noch nicht gespeichert',
  conflict: 'Konflikt'
};
