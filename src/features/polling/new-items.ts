import type { Baseline, FeedItem } from '../sources/sources.types';

const MAX_SEEN_IDS = 500;
/** Item times further ahead than this are not trusted to move the watermark: clocks drift, dates can lie. */
const MAX_CLOCK_SKEW_MS = 10 * 60_000;

/**
 * Items worth an alert: never seen before and, for mail, not older than anything seen so far. The time
 * check keeps old unread mail that scrolls into the feed from alerting; an incident, though, can join the
 * list long after it was created (escalated or reassigned to you), so incidents alert whenever unseen.
 * Without a baseline (first check) nothing is new, so installing does not flood.
 */
export function findNewItems(items: FeedItem[], baseline?: Baseline, { byTime = true } = {}): FeedItem[] {
  if (!baseline) return [];
  const seen = new Set(baseline.seenIds);
  return items.filter((item) => !seen.has(seenKey(item)) && (!byTime || isNotOlderThan(item, baseline.watermark)));
}

/** An item as last seen: a Gmail conversation that gains a message keeps its id but not its time, so it counts as new. */
function seenKey(item: FeedItem): string {
  return `${item.id}@${item.timestamp}`;
}

/** One item dated in the future must not silence every later one, so such times don't raise the watermark. */
export function nextBaseline(items: FeedItem[], previous?: Baseline, now = Date.now()): Baseline {
  const seenIds = [...new Set([...items.map(seenKey), ...(previous?.seenIds ?? [])])];
  const latestTrusted = now + MAX_CLOCK_SKEW_MS;
  const itemTimes = items.map((item) => Date.parse(item.timestamp)).filter((time) => Number.isFinite(time) && time <= latestTrusted);
  return {
    seenIds: seenIds.slice(0, MAX_SEEN_IDS),
    watermark: Math.min(Math.max(previous?.watermark ?? 0, ...itemTimes), latestTrusted),
  };
}

/** Ties count: two emails can share a second, and the one already seen is skipped by its key. */
function isNotOlderThan(item: FeedItem, watermark: number): boolean {
  const time = Date.parse(item.timestamp);
  return Number.isNaN(time) || time >= watermark;
}
