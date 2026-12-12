// Date and time helpers. Dates from the API are 'YYYY-MM-DD'; times are 'HH:MM' (branch local time).

// Local date as YYYY-MM-DD, offset in days from today
export function isoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function shiftDate(yyyyMmDd, days) {
  const d = new Date(`${yyyyMmDd}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const asDate = (s) => new Date(`${s}T00:00:00`);

// "Sat, 12 Dec 2026"
export function shortDate(s) {
  if (!s) return '';
  return asDate(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

// "Saturday, 12 December 2026"
export function longDate(s) {
  if (!s) return '';
  return asDate(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

// "12 Dec 2026"
export function dayMonthYear(s) {
  if (!s) return '';
  return asDate(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// "19:00" -> "7:00 PM"
export function time12(hhmm) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const TZ = 'Asia/Kuala_Lumpur';
const TZ_LABEL = 'MYT';
const ymdInTz = (d) => d.toLocaleDateString('en-CA', { timeZone: TZ });

export function clockTime(iso) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
}

// ISO timestamp -> "12 Dec 2026 · 3:41 PM MYT"
export function stamp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ })} · ${clockTime(iso)} ${TZ_LABEL}`;
}

// ISO timestamp -> "Today · 3:48 PM MYT" / "Yesterday · …" / "12 Dec 2026 · …"
export function relativeStamp(iso) {
  if (!iso) return '';
  const day = ymdInTz(new Date(iso));
  const today = ymdInTz(new Date());
  const yesterday = ymdInTz(new Date(Date.now() - 86400000));
  if (day === today) return `Today · ${clockTime(iso)} ${TZ_LABEL}`;
  if (day === yesterday) return `Yesterday · ${clockTime(iso)} ${TZ_LABEL}`;
  return stamp(iso);
}

// Adds sizing to Unsplash photo URLs so pages load quickly
export function photo(url, width = 900) {
  if (!url) return '';
  if (url.includes('images.unsplash.com') && !url.includes('?')) return `${url}?auto=format&fit=crop&w=${width}&q=70`;
  return url;
}

export function guests(n) {
  return `${n} guest${n === 1 ? '' : 's'}`;
}

export function minutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

// Groups days with the same value into runs: [{ label: 'Tue–Sun', value }, { label: 'Monday', value }]
export function groupDays(valueForDay) {
  const runs = [];
  for (const d of WEEK_ORDER) {
    const v = valueForDay(d);
    const last = runs[runs.length - 1];
    if (last && last.value === v) last.days.push(d);
    else runs.push({ value: v, days: [d] });
  }
  // Open days first, closed days last (e.g. "Tue–Sun · …" then "Monday · Closed")
  runs.sort((a, b) => (a.value === 'Closed') - (b.value === 'Closed'));
  return runs.map((r) => ({
    value: r.value,
    days: r.days,
    label: r.days.length === 1 ? DAY_LONG[r.days[0]] : `${DAY_SHORT[r.days[0]]}–${DAY_SHORT[r.days[r.days.length - 1]]}`,
  }));
}

export { DAY_LONG, DAY_SHORT, WEEK_ORDER };

export function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}