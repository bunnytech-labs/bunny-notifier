import { withoutHandled, rememberHandled } from '../actions/handled.storage';
import { runGmailAction } from '../gmail/gmail.actions';
import { fetchIncidentStatus, type IncidentStatus } from '../pagerduty/pagerduty.api';
import type { FeedItem, FetchResult, GmailSource, PagerDutySource } from '../sources/sources.types';
import { incidentNumbers, isFullyResolved, isPagerDutyAlertEmail, regionOfSender } from './pagerduty-mail';

/** Resolved stays resolved, so those answers are kept; anything else is asked again next time. */
const resolvedIncidents = new Set<string>();

/**
 * Drops PagerDuty reminder emails whose incidents are all resolved, before they can alert, and
 * marks them read. PagerDuty bundles reminders, so one can arrive after its incident was resolved.
 */
export async function withoutResolvedPagerDutyAlerts(
  source: GmailSource,
  result: FetchResult,
  pagerDutySources: PagerDutySource[],
): Promise<FetchResult> {
  const alerts = result.items.filter(isPagerDutyAlertEmail);
  if (alerts.length === 0 || pagerDutySources.length === 0) return result;

  const resolved: FeedItem[] = [];
  for (const email of alerts) {
    if (await allIncidentsResolved(email, pagerDutySources)) resolved.push(email);
  }
  if (resolved.length === 0) return result;

  const now = Date.now();
  await rememberHandled(source.id, resolved.map((email) => email.id), now);
  await markRead(source, resolved);
  return withoutHandled(result, Object.fromEntries(resolved.map((email) => [email.id, now])), now);
}

/** Best effort: the email is already hidden, so a failure here only leaves it unread in Gmail. */
async function markRead(source: GmailSource, emails: FeedItem[]): Promise<void> {
  const threadIds = emails.flatMap((email) => (email.threadId ? [email.threadId] : []));
  try {
    if (threadIds.length) await runGmailAction(source.accountIndex, 'markRead', threadIds);
  } catch {
    // Signed out or Gmail changed: nothing to undo.
  }
}

async function allIncidentsResolved(email: FeedItem, pagerDutySources: PagerDutySource[]): Promise<boolean> {
  const numbers = incidentNumbers(email);
  if (numbers.length === 0) return false;
  const region = regionOfSender(email);
  const candidates = pagerDutySources
    .filter((source) => source.apiToken.trim())
    .sort((a, b) => Number(b.region === region) - Number(a.region === region));
  const statuses = await Promise.all(numbers.map((number) => statusOf(number, candidates)));
  return isFullyResolved(statuses);
}

/** The first account that knows the incident answers; a failure counts as unknown. */
async function statusOf(incidentNumber: number, candidates: PagerDutySource[]): Promise<IncidentStatus | undefined> {
  for (const source of candidates) {
    const key = `${source.apiToken}#${incidentNumber}`;
    if (resolvedIncidents.has(key)) return 'resolved';
    const status = await fetchIncidentStatus(source, incidentNumber).catch(() => undefined);
    if (status === 'resolved') resolvedIncidents.add(key);
    if (status) return status;
  }
  return undefined;
}
