import { withoutHandled, rememberHandled } from '../actions/handled.storage';
import { runGmailAction } from '../gmail/gmail.actions';
import { fetchIncidentStatus, type IncidentStatus } from '../pagerduty/pagerduty.api';
import type { FeedItem, FetchResult, GmailSource, PagerDutySource } from '../sources/sources.types';
import { allIncidentNumbers, isFullyResolved, isPagerDutyAlertEmail, regionOfSender } from './pagerduty-mail';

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
  const numbers = allIncidentNumbers(email);
  const account = sendingAccount(email, pagerDutySources);
  if (!numbers || !account) return false;
  const statuses = await Promise.all(numbers.map((number) => statusOf(number, account)));
  return isFullyResolved(statuses);
}

/**
 * Incident numbers are per account, and the feed shows only the sender's region, so the email can be
 * checked only when exactly one account (one token) in that region could have sent it.
 */
function sendingAccount(email: FeedItem, pagerDutySources: PagerDutySource[]): PagerDutySource | undefined {
  const region = regionOfSender(email);
  const byToken = new Map(
    pagerDutySources
      .filter((source) => source.region === region && source.apiToken.trim())
      .map((source) => [source.apiToken.trim(), source]),
  );
  return byToken.size === 1 ? [...byToken.values()][0] : undefined;
}

/** A failed lookup counts as unknown, which keeps the alert. */
async function statusOf(incidentNumber: number, account: PagerDutySource): Promise<IncidentStatus | undefined> {
  const key = `${account.apiToken.trim()}#${incidentNumber}`;
  if (resolvedIncidents.has(key)) return 'resolved';
  const status = await fetchIncidentStatus(account, incidentNumber).catch(() => undefined);
  if (status === 'resolved') resolvedIncidents.add(key);
  return status;
}
