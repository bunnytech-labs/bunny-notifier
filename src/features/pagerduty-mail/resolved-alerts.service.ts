import { withoutHandled, rememberHandled } from '../actions/handled.storage';
import { runGmailAction } from '../gmail/gmail.actions';
import { fetchMessageText } from '../gmail/gmail.message';
import { fetchIncident, type IncidentSummary } from '../pagerduty/pagerduty.api';
import type { FeedItem, FetchResult, GmailSource, PagerDutySource } from '../sources/sources.types';
import { incidentNumbersIn, isPagerDutyAlertEmail, namesIncident, regionOfSender } from './pagerduty-mail';

/** PagerDuty requests one check may spend on reminders, well under its per-token rate limit. */
const LOOKUPS_PER_CHECK = 40;
/** How long an answer other than resolved is reused before PagerDuty is asked again. */
const OPEN_ANSWER_MS = 2 * 60_000;
const MAX_REMEMBERED = 500;

interface Answer {
  incident?: IncidentSummary;
  at: number;
}

/** Answers by token and incident number; resolved stays resolved, so those are kept. */
const answers = new Map<string, Answer>();
/** An email's text is read once, by Gmail source, entry and what the entry shows, so a thread that grows is read again. */
const textOfEmail = new Map<string, string | undefined>();

/** The PagerDuty requests left for this check; shared by every Gmail source in one check. */
export interface LookupBudget {
  remaining: number;
}

export function lookupBudget(): LookupBudget {
  return { remaining: LOOKUPS_PER_CHECK };
}

/**
 * Drops PagerDuty reminder emails whose incidents are all resolved, before they can alert, and
 * marks them read. PagerDuty bundles reminders, so one can arrive after its incident was resolved.
 * Anything that can't be shown to be resolved, in the account that sent the email, still alerts.
 */
export async function withoutResolvedPagerDutyAlerts(
  source: GmailSource,
  result: FetchResult,
  pagerDutySources: PagerDutySource[],
  budget: LookupBudget = lookupBudget(),
): Promise<FetchResult> {
  const alerts = result.items.filter(isPagerDutyAlertEmail);
  if (alerts.length === 0 || pagerDutySources.length === 0) return result;

  // Side by side, so a handful of reminders can't hold up the check, and with it every source's alerts.
  const verdicts = await Promise.all(alerts.map((email) => allIncidentsResolved(email, source, pagerDutySources, budget)));
  const resolved = alerts.filter((_, index) => verdicts[index]);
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

async function allIncidentsResolved(
  email: FeedItem,
  gmail: GmailSource,
  pagerDutySources: PagerDutySource[],
  budget: LookupBudget,
): Promise<boolean> {
  const account = sendingAccount(email, pagerDutySources);
  if (!account) return false;
  const text = await fullTextOf(email, gmail);
  const numbers = text === undefined ? undefined : incidentNumbersIn(email, text);
  if (!text || !numbers) return false;
  const incidents = await Promise.all(numbers.map((number) => incidentOf(number, account, budget)));
  return incidents.every((incident) => incident?.status === 'resolved' && namesIncident(text, incident));
}

/** The whole email, from a thread of that one message only; undefined when it can't be read. */
async function fullTextOf(email: FeedItem, gmail: GmailSource): Promise<string | undefined> {
  if (!email.threadId) return undefined;
  const key = `${gmail.id}:${email.id}:${email.threadId}:${email.timestamp}:${email.title}`;
  if (textOfEmail.has(key)) return textOfEmail.get(key);

  try {
    const text = await fetchMessageText(gmail.accountIndex, email.threadId);
    remember(textOfEmail, key, text);
    return text;
  } catch {
    return undefined; // Offline or signed out: try again on the next check.
  }
}

/**
 * Incident numbers are per account, and the feed shows only the sender's region, so the email can be
 * checked only when exactly one account (one token) in that region could have sent it. Every configured
 * account counts as a possible sender, but only an enabled one may quiet an email.
 */
function sendingAccount(email: FeedItem, pagerDutySources: PagerDutySource[]): PagerDutySource | undefined {
  const region = regionOfSender(email);
  const inRegion = pagerDutySources.filter((source) => source.region === region && source.apiToken.trim());
  const tokens = new Set(inRegion.map((source) => source.apiToken.trim()));
  return tokens.size === 1 ? inRegion.find((source) => source.enabled) : undefined;
}

/** A failed or skipped lookup counts as unknown, which keeps the alert. */
async function incidentOf(incidentNumber: number, account: PagerDutySource, budget: LookupBudget): Promise<IncidentSummary | undefined> {
  const key = `${account.region}:${account.apiToken.trim()}#${incidentNumber}`;
  const known = answers.get(key);
  if (known && (known.incident?.status === 'resolved' || Date.now() - known.at < OPEN_ANSWER_MS)) return known.incident;
  if (budget.remaining <= 0) return undefined;

  budget.remaining -= 1;
  try {
    const incident = await fetchIncident(account, incidentNumber);
    remember(answers, key, { incident, at: Date.now() });
    return incident;
  } catch {
    budget.remaining = 0; // Rate limited or offline: leave the rest for a later check.
    return undefined;
  }
}

function remember<T>(map: Map<string, T>, key: string, value: T): void {
  if (map.size >= MAX_REMEMBERED) map.delete(map.keys().next().value!);
  map.set(key, value);
}
