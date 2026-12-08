// Explicit formats keep dense grids comparable across rows and browser locales.
const counts = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const dollars = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** int64 fields arrive as bigint. */
export const number = (value: number | bigint) => counts.format(value);
/** USD belongs in the column label, not in each cell. */
export const usd = (value: number) => dollars.format(value);

/** DD/MM/YY HH:mm in the browser's timezone with a 24-hour clock. */
export function date(value: string) {
  const time = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${pad(time.getDate())}/${pad(time.getMonth() + 1)}/${pad(time.getFullYear() % 100)} ${pad(time.getHours())}:${pad(time.getMinutes())}`;
}

/** Compact elapsed time: 42s, 7m, 3h, 5d. Recomputed on render: every push re-renders. */
export function ago(value: string) {
  const seconds = Math.max(0, Math.round((Date.now() - Date.parse(value)) / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86_400)}d`;
}
