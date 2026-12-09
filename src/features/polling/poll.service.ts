import { browser } from 'wxt/browser';
import { forgetExpiredHandled, handledItemsItem, withoutHandled } from '../actions/handled.storage';
import { alertNewItems } from '../alerts/alerts.service';
import { updateBadge } from '../badge/badge.service';
import { lookupBudget, withoutResolvedPagerDutyAlerts, type LookupBudget } from '../pagerduty-mail/resolved-alerts.service';
import { syncRinging } from '../ringing/ringing.service';
import { settingsItem, sourceStatesItem, updateSourceStates } from '../sources/sources.storage';
import type { FeedItem, PagerDutySource, Source, SourceState } from '../sources/sources.types';
import { fetchSource } from './fetch-source';
import { findNewItems, nextBaseline } from './new-items';

export const POLL_ALARM = 'poll';
const MIN_POLL_MINUTES = 0.5;

interface PollResult {
  source: Source;
  state: SourceState;
  newItems: FeedItem[];
}

let currentPoll: Promise<void> | undefined;
let queuedPoll: Promise<void> | undefined;
/** Sources whose list changed (account, token, region or filters): their next check starts over, like a first one. */
const startingOver = new Set<string>();

export function startOver(sourceIds: string[]): void {
  for (const id of sourceIds) startingOver.add(id);
}

/** Sources that now list something else than before, so what was seen, alerted or kept for them no longer applies. */
export function sourcesWithNewList(next: Source[], previous: Source[] = []): string[] {
  const listBefore = new Map(previous.map((source) => [source.id, listOf(source)]));
  return next.filter((source) => listBefore.has(source.id) && listBefore.get(source.id) !== listOf(source)).map((source) => source.id);
}

function listOf(source: Source): string {
  return JSON.stringify(
    source.kind === 'gmail'
      ? [source.accountIndex, source.label]
      : [source.region, source.apiToken.trim(), source.onlyMine, source.onlyHighUrgency, source.includeAcknowledged],
  );
}

/** Runs one check of every source; a call during a check queues exactly one more. */
export function pollAll(): Promise<void> {
  if (!currentPoll) {
    currentPoll = runPoll().finally(() => (currentPoll = undefined));
    return currentPoll;
  }
  queuedPoll ??= currentPoll.then(() => {
    queuedPoll = undefined;
    return pollAll();
  });
  return queuedPoll;
}

export async function schedulePolling(): Promise<void> {
  const { pollMinutes } = await settingsItem.getValue();
  const periodInMinutes = Math.max(MIN_POLL_MINUTES, pollMinutes);
  const existing = await browser.alarms.get(POLL_ALARM);
  if (existing?.periodInMinutes === periodInMinutes) return;
  await browser.alarms.create(POLL_ALARM, { periodInMinutes });
}

/** Chrome stops an extension worker after 30 s without an extension call; a check this long calls one meanwhile. */
const KEEP_AWAKE_MS = 20_000;

async function runPoll(): Promise<void> {
  const keepAwake = setInterval(() => void browser.runtime.getPlatformInfo().catch(() => undefined), KEEP_AWAKE_MS);
  try {
    await forgetExpiredHandled();
    const fresh = new Set(startingOver);
    startingOver.clear();
    const [{ sources }, previousStates, handled] = await Promise.all([
      settingsItem.getValue(),
      sourceStatesItem.getValue(),
      handledItemsItem.getValue(),
    ]);
    const enabled = sources.filter((source) => source.enabled);
    // Disabled accounts too: each is a possible sender of a reminder, which keeps it from being guessed.
    const pagerDutySources = sources.filter((source): source is PagerDutySource => source.kind === 'pagerduty');
    const budget = lookupBudget();
    const enabledIds = new Set(enabled.map((source) => source.id));
    // Each source is shown, rung and alerted as soon as it answers: a slow mailbox never holds up an incident.
    const results = await Promise.all(
      enabled.map(async (source) => {
        const result = await pollSource(source, fresh.has(source.id) ? undefined : previousStates[source.id], handled[source.id], pagerDutySources, budget);
        await publish(result, enabledIds);
        return result;
      }),
    );
    // Then drop what disabled or removed sources left behind.
    const kept = await updateSourceStates((states) => Object.fromEntries(Object.entries(states).filter(([id]) => enabledIds.has(id)))).catch(
      (error) => (console.error('Storing the check failed', error), Object.fromEntries(results.map(({ source, state }) => [source.id, state]))),
    );
    await updateBadge(Object.values(kept)).catch((error) => console.error('Badge failed', error));
    // With no PagerDuty source left to check, a ring from one just turned off still has to stop.
    if (!enabled.some((source) => source.kind === 'pagerduty')) await syncRinging();
  } catch (error) {
    console.error('Poll failed', error);
  } finally {
    clearInterval(keepAwake);
  }
}

let publishing: Promise<void> = Promise.resolve();

/**
 * Stores one source's check, then updates the badge, the ring and its alerts, one source at a time. Each step
 * stands alone: a failed write (a full storage quota) never costs this or any other source its ring or alerts.
 */
function publish({ source, state, newItems }: PollResult, enabledIds: Set<string>): Promise<void> {
  publishing = publishing.then(async () => {
    const states = await updateSourceStates((stored) => ({ ...stored, [source.id]: state })).catch(async (error) => {
      console.error('Storing the check failed', error);
      return { ...(await sourceStatesItem.getValue().catch(() => ({}))), [source.id]: state };
    });
    const shown = Object.entries(states).filter(([id]) => enabledIds.has(id)).map(([, each]) => each);
    await updateBadge(shown).catch((error) => console.error('Badge failed', error));
    if (source.kind === 'pagerduty') await syncRinging(states).catch((error) => console.error('Ringing failed', error));
    await alertNewItems(source, state, newItems).catch((error) => console.error('Alert failed', error));
  });
  return publishing;
}

async function pollSource(
  source: Source,
  previous: SourceState | undefined,
  handled: Record<string, number> | undefined,
  pagerDutySources: PagerDutySource[],
  budget: LookupBudget,
): Promise<PollResult> {
  try {
    const fetched = withoutHandled(await fetchSource(source), handled);
    // A failed check must never cost the account its mail or a real alert.
    const result =
      source.kind === 'gmail'
        ? await withoutResolvedPagerDutyAlerts(source, fetched, pagerDutySources, budget).catch(() => fetched)
        : fetched;
    return {
      source,
      newItems: findNewItems(result.items, previous?.baseline, { byTime: source.kind === 'gmail' }),
      state: { ...result, lastChecked: Date.now(), baseline: nextBaseline(result.items, previous?.baseline) },
    };
  } catch (error) {
    return {
      source,
      newItems: [],
      state: {
        // A failed PagerDuty check keeps its last incidents, so they keep ringing instead of going quiet.
        items: source.kind === 'pagerduty' ? (previous?.items ?? []) : [],
        count: 0,
        homeUrl: previous?.homeUrl,
        accountLabel: previous?.accountLabel,
        baseline: previous?.baseline,
        lastChecked: Date.now(),
        error: error instanceof Error ? error.message : String(error),
      },
    };
  }
}
