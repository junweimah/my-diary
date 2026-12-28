// Dates are plain "YYYY-MM-DD" text everywhere, so time zones can't shift them.

const pad = (n) => String(n).padStart(2, '0');

export const isDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text);
// Also turns down dates that don't exist, such as 30 February.
export const isRealDate = (text) => isDate(text) && !Number.isNaN(Date.parse(text)) && addDays(text, 0) === text;

export function today(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(date, days) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function format(date, options) {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

export const longDate = (date) => format(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const shortDate = (date) => format(date, { weekday: 'short', day: 'numeric', month: 'short' });
export const fullDate = (date) => format(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const monthName = (date) => format(date, { month: 'long', year: 'numeric' });
