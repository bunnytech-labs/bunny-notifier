import { withoutHandled, rememberHandled } from '../actions/handled.storage';
import { runGmailAction } from '../gmail/gmail.actions';
import { fetchMessageText } from '../gmail/gmail.message';
import { fetchIncidentStatus, type IncidentStatus } from '../pagerduty/pagerduty.api';
import type { FeedItem, FetchResult, GmailSource, PagerDutySource } from '../sources/sources.types';
import { allIncidentNumbers, announcedIncidentCount, isFullyResolved, isPagerDutyAlertEmail, regionOfSender } from './pagerduty-mail';

/** Resolved stays resolved, so those answers are kept; anything else is asked again next time. */
const resolvedIncidents = new Set<string>();
/** An email never changes, so the incident numbers read from its full text are kept by email id. */
const numbersReadFromEmail = new Map<string, number[] | undefined>();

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
    if (await allIncidentsResolved(email, source, pagerDutySources)) resolved.push(email);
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

async function allIncidentsResolved(email: FeedItem, gmail: GmailSource, pagerDutySources: PagerDutySource[]): Promise<boolean> {
  const account = sendingAccount(email, pagerDutySources);
  if (!account) return false;
  const numbers = allIncidentNumbers(email) ?? (await numbersFromFullText(email, gmail));
  if (!numbers) return false;
  const statuses = await Promise.all(numbers.map((number) => statusOf(number, account)));
  return isFullyResolved(statuses);
}

/** Gmail's preview often stops after the first incident, so the whole email is read for the rest. */
async function numbersFromFullText(email: FeedItem, gmail: GmailSource): Promise<number[] | undefined> {
  if (!email.threadId || announcedIncidentCount(email) === undefined) return undefined;
  const key = `${gmail.id}:${email.id}`;
  if (numbersReadFromEmail.has(key)) return numbersReadFromEmail.get(key);

  try {
    const text = await fetchMessageText(gmail.accountIndex, email.threadId);
    const numbers = text === undefined ? undefined : allIncidentNumbers({ ...email, snippet: text });
    numbersReadFromEmail.set(key, numbers);
    return numbers;
  } catch {
    return undefined; // Offline or signed out: try again on the next check.
  }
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
