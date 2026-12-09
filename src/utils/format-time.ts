const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Compact age such as "now", "5m", "3h", "2d", or a short date beyond a week. */
export function formatAge(time: string | number, now = Date.now()): string {
  const timestamp = typeof time === 'number' ? time : Date.parse(time);
  if (Number.isNaN(timestamp)) return '';

  const elapsed = Math.max(0, now - timestamp);
  if (elapsed < MINUTE) return 'now';
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}m`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}h`;
  if (elapsed < 7 * DAY) return `${Math.floor(elapsed / DAY)}d`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
