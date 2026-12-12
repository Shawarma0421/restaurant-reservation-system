import { groupDays, minutes, time12 } from '../../utils/format';

// Rows for the "Service periods" summary: days · opening hours · bookable services
export function serviceRows(hours) {
  const byDay = {};
  for (let d = 0; d < 7; d++) byDay[d] = hours.filter((h) => h.dayOfWeek === d).sort((a, b) => a.open.localeCompare(b.open));
  const key = (d) => (byDay[d].length ? JSON.stringify(byDay[d].map((p) => [p.name, p.open, p.close])) : 'Closed');
  return groupDays(key).map((g) => {
    const p = byDay[g.days[0]];
    if (!p.length) return { days: g.label, hours: 'Closed', services: [] };
    const open = p.reduce((a, x) => (minutes(x.open) < minutes(a) ? x.open : a), p[0].open);
    const close = p.reduce((a, x) => (minutes(x.close) > minutes(a) ? x.close : a), p[0].close);
    return { days: g.label, hours: `${time12(open)} – ${time12(close)}`, services: p.map((x) => `${x.name} ${time12(x.open)}–${time12(x.close)}`) };
  });
}