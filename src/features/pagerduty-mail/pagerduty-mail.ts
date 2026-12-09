import type { FeedItem, PagerDutyRegion } from '../sources/sources.types';

/** PagerDuty's reminder emails, e.g. "[PagerDuty Low-Urgency ALERT] You have 3 TRIGGERED Incidents (a42c8)". */
export function isPagerDutyAlertEmail(item: FeedItem): boolean {
  return /@(?:[\w-]+\.)*pagerduty\.com$/i.test(item.authorEmail ?? '') && /\[PagerDuty\b[^\]]*\bALERT\]/i.test(item.title);
}

/** Incident numbers the email names ("Incident #2160"), from its subject and snippet. */
export function incidentNumbers(item: FeedItem): number[] {
  const text = `${item.title} ${item.snippet}`;
  return [...new Set([...text.matchAll(/\bincident\s*#\s?(\d{1,9})\b/gi)].map((match) => Number(match[1])))];
}

/** How many incidents the subject covers: "You have 3 TRIGGERED Incidents" → 3, "… Incident #2160 …" → 1. */
export function announcedIncidentCount(item: FeedItem): number | undefined {
  const count = /\byou have (\d+) triggered incidents?\b/i.exec(item.title);
  if (count) return Number(count[1]);
  return /\bincident\s*#\s?\d/i.test(item.title) ? 1 : undefined;
}

/** Every incident the email covers, or undefined when its subject and snippet don't name them all. */
export function allIncidentNumbers(item: FeedItem): number[] | undefined {
  const numbers = incidentNumbers(item);
  return numbers.length > 0 && numbers.length === announcedIncidentCount(item) ? numbers : undefined;
}

/** no-reply@eu.pagerduty.com comes from the EU service region. */
export function regionOfSender(item: FeedItem): PagerDutyRegion {
  return /@(?:[\w-]+\.)*eu\.pagerduty\.com$/i.test(item.authorEmail ?? '') ? 'eu' : 'us';
}

/** Quiet only when every incident is known and resolved; anything unknown still alerts. */
export function isFullyResolved(statuses: (string | undefined)[]): boolean {
  return statuses.length > 0 && statuses.every((status) => status === 'resolved');
}
