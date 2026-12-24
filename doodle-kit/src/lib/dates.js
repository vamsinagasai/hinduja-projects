// Dates are plain "2026-12-24" strings. The maths runs in UTC, so a clock change
// can never skip or repeat a day.
const DAY = 86400000;
const ISO = /^([1-9]\d{3})-(\d{2})-(\d{2})$/;

const toTime = (iso) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (time) => new Date(time).toISOString().slice(0, 10);

export function makeIso(year, month, day) {
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isIso(iso) ? iso : null;
}

export function isIso(text) {
  if (!ISO.test(text)) return false;
  const time = toTime(text);
  // Some engines roll 2026-02-30 over to March, so compare the round trip.
  return !Number.isNaN(time) && toIso(time) === text;
}

export function today() {
  const now = new Date();
  return makeIso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function addDays(iso, count) {
  return toIso(toTime(iso) + count * DAY);
}

// Keeps the day number, or uses the last day when the new month is shorter.
export function addMonths(iso, count) {
  const [year, month, day] = iso.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1 + count, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, last));
  return toIso(first.getTime());
}

// 0 is Sunday, 6 is Saturday.
export function weekday(iso) {
  return new Date(toTime(iso)).getUTCDay();
}

export function startOfWeek(iso, firstDay) {
  return addDays(iso, -((weekday(iso) - firstDay + 7) % 7));
}

// Rows of seven, with null for the cells that belong to another month.
export function monthGrid(iso, firstDay) {
  const month = iso.slice(0, 7);
  const weeks = [];
  let day = startOfWeek(`${month}-01`, firstDay);
  do {
    const week = Array.from({ length: 7 }, (_, index) => addDays(day, index));
    weeks.push(week.map((date) => (date.startsWith(month) ? date : null)));
    day = addDays(day, 7);
  } while (day.startsWith(month));
  return weeks;
}

// How one language writes, reads and lays out dates. Building the formatters is
// slow enough to notice in a grid of days, so each language is built once.
const locales = new Map();
export function dateLocale(language) {
  if (!locales.has(language)) locales.set(language, buildLocale(language));
  return locales.get(language);
}

function buildLocale(language) {
  let locale;
  try {
    locale = new Intl.Locale(language);
  } catch {
    locale = new Intl.Locale('en');
  }
  const format = (options) => {
    const formatter = new Intl.DateTimeFormat(locale, {
      ...options, timeZone: 'UTC', calendar: 'gregory', numberingSystem: 'latn',
    });
    return (iso) => formatter.format(toTime(iso));
  };

  const parts = new Intl.DateTimeFormat(locale, {
    day: '2-digit', month: '2-digit', year: 'numeric', calendar: 'gregory', numberingSystem: 'latn',
  }).formatToParts(0);
  const order = parts.map((part) => part.type).filter((type) => ['day', 'month', 'year'].includes(type));
  const divider = parts.find((part) => part.type === 'literal' && /[./-]/.test(part.value))?.value.match(/[./-]/)[0] ?? '/';
  const letters = { day: 'dd', month: 'mm', year: 'yyyy' };

  const info = locale.getWeekInfo?.() ?? locale.weekInfo;
  const firstDay = (info?.firstDay ?? 1) % 7;

  return {
    firstDay,
    pattern: order.map((type) => letters[type]).join(divider),
    full: format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    month: format({ month: 'long', year: 'numeric' }),
    dayName: format({ weekday: 'long' }),
    // Some languages have no short names, and a full one does not fit a column.
    dayShort: (iso) => {
      const short = format({ weekday: 'short' })(iso);
      return short.length > 4 ? format({ weekday: 'narrow' })(iso) : short;
    },

    write(iso) {
      const [year, month, day] = iso.split('-');
      const values = { year, month, day };
      return order.map((type) => values[type]).join(divider);
    },

    // Accepts the local order with any divider, or an ISO date. Returns null otherwise.
    read(text) {
      const trimmed = text.trim();
      if (isIso(trimmed)) return trimmed;
      const numbers = trimmed.match(/^(\d{1,4})[\s./-]+(\d{1,2})[\s./-]+(\d{1,4})$/)?.slice(1).map(Number);
      if (!numbers) return null;
      const values = Object.fromEntries(order.map((type, index) => [type, numbers[index]]));
      return makeIso(values.year, values.month, values.day);
    },
  };
}
