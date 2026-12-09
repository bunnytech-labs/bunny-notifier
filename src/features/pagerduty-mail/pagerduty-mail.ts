import type { FeedItem, PagerDutyRegion } from '../sources/sources.types';

/** More incidents than this in one email are left to alert: each costs a PagerDuty request with the user's token. */
export const MAX_INCIDENTS_PER_EMAIL = 20;
/** Long titles may be cut short in the email, so only their start has to match. */
const TITLE_MATCH_LENGTH = 40;

/** PagerDuty's reminder emails, e.g. "[PagerDuty Low-Urgency ALERT] You have 3 TRIGGERED Incidents (a42c8)". */
export function isPagerDutyAlertEmail(item: FeedItem): boolean {
  return /@(?:[\w-]+\.)*pagerduty\.com$/i.test(item.authorEmail ?? '') && /\[PagerDuty\b[^\]]*\bALERT\]/i.test(item.title);
}

/** Incident numbers a text names ("Incident #2160"), each once. */
export function incidentNumbers(text: string): number[] {
  return [...new Set([...text.matchAll(/\bincident\s*#\s?(\d{1,9})\b/gi)].map((match) => Number(match[1])))];
}

/** How many incidents the subject covers: "You have 3 TRIGGERED Incidents" → 3, "… Incident #2160 …" → 1. */
export function announcedIncidentCount(item: FeedItem): number | undefined {
  const count = /\byou have (\d{1,9}) triggered incidents?\b/i.exec(item.title);
  if (count) return Number(count[1]);
  return /\bincident\s*#\s?\d/i.test(item.title) ? 1 : undefined;
}

/**
 * Every incident the email covers, read from its subject and whole text, or undefined when they don't
 * number exactly what the subject announces. Only the whole email is trusted: a cut-short preview plus a
 * number written into an incident's title could otherwise stand in for the incidents cut off.
 */
export function incidentNumbersIn(item: FeedItem, fullText: string): number[] | undefined {
  const announced = announcedIncidentCount(item);
  if (announced === undefined || announced > MAX_INCIDENTS_PER_EMAIL) return undefined;
  const numbers = incidentNumbers(`${item.title} ${fullText}`);
  return numbers.length > 0 && numbers.length === announced ? numbers : undefined;
}

/**
 * Incident numbers are per PagerDuty account, so a number alone may be another account's incident.
 * The email must also carry the incident's title, as PagerDuty's reminders do, and when its links name
 * the account they live in, that must be the incident's account.
 */
export function namesIncident(fullText: string, incident: { title: string; accountHost?: string }): boolean {
  const wanted = normalized(incident.title).slice(0, TITLE_MATCH_LENGTH);
  if (!wanted || !normalized(fullText).includes(wanted)) return false;
  const linked = linkedAccountHosts(fullText);
  return linked.length === 0 || (linked.length === 1 && linked[0] === incident.accountHost);
}

/** The PagerDuty accounts the email's incident links point to, e.g. ["acme.pagerduty.com"]. */
export function linkedAccountHosts(fullText: string): string[] {
  const links = fullText.matchAll(/https:\/\/([a-z0-9-]+(?:\.eu)?\.pagerduty\.com)\/incidents\//gi);
  return [...new Set([...links].map((match) => match[1]!.toLowerCase()))];
}

/** no-reply@eu.pagerduty.com comes from the EU service region. */
export function regionOfSender(item: FeedItem): PagerDutyRegion {
  return /@(?:[\w-]+\.)*eu\.pagerduty\.com$/i.test(item.authorEmail ?? '') ? 'eu' : 'us';
}

function normalized(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}
