// Days are "2026-01-31" and hours are whole numbers, both in the time of the
// spaces. Formatting in UTC keeps the browser's own time zone out of it.

const format = (options) => {
  const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options });
  return (day) => formatter.format(new Date(`${day}T00:00:00Z`));
};

export const weekday = format({ weekday: 'short' });
export const dayNumber = format({ day: 'numeric' });
export const month = format({ month: 'short' });
export const longDay = format({ weekday: 'long', day: 'numeric', month: 'long' });

export function hourLabel(hour) {
  if (hour === 24) return 'midnight';
  return `${hour % 12 || 12}\u00a0${hour < 12 ? 'am' : 'pm'}`;
}

export const rangeLabel = (start, end) => `${hourLabel(start)} to ${hourLabel(end)}`;

export const hoursLabel = (count) => (count === 1 ? '1 hour' : `${count} hours`);

/** Joins neighbouring hours: [9, 10, 14] becomes [[9, 11], [14, 15]]. */
export function toRanges(hours) {
  const ranges = [];
  for (const hour of hours) {
    const last = ranges.at(-1);
    if (last && last[1] === hour) last[1] = hour + 1;
    else ranges.push([hour, hour + 1]);
  }
  return ranges;
}

export const rangesLabel = (hours) =>
  new Intl.ListFormat('en-GB').format(toRanges(hours).map(([start, end]) => rangeLabel(start, end)));
