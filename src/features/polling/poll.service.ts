import { browser } from 'wxt/browser';
import { forgetExpiredHandled, handledItemsItem, withoutHandled } from '../actions/handled.storage';
import { alertNewItems } from '../alerts/alerts.service';
import { updateBadge } from '../badge/badge.service';
import { lookupBudget, withoutResolvedPagerDutyAlerts, type LookupBudget } from '../pagerduty-mail/resolved-alerts.service';
import { syncRinging } from '../ringing/ringing.service';
import { settingsItem, sourceStatesItem } from '../sources/sources.storage';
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

async function runPoll(): Promise<void> {
  try {
    await forgetExpiredHandled();
    const [{ sources }, previousStates, handled] = await Promise.all([
      settingsItem.getValue(),
      sourceStatesItem.getValue(),
      handledItemsItem.getValue(),
    ]);
    const enabled = sources.filter((source) => source.enabled);
    // Disabled accounts too: each is a possible sender of a reminder, which keeps it from being guessed.
    const pagerDutySources = sources.filter((source): source is PagerDutySource => source.kind === 'pagerduty');
    const budget = lookupBudget();
    const results = await Promise.all(
      enabled.map((source) => pollSource(source, previousStates[source.id], handled[source.id], pagerDutySources, budget)),
    );

    await sourceStatesItem.setValue(Object.fromEntries(results.map(({ source, state }) => [source.id, state])));
    // The new items are already stored as seen, so nothing before their alerts may stop them.
    await updateBadge(results.map(({ state }) => state)).catch((error) => console.error('Badge failed', error));
    await syncRinging().catch((error) => console.error('Ringing failed', error));
    await Promise.all(results.map(({ source, state, newItems }) => alertNewItems(source, state, newItems)));
  } catch (error) {
    console.error('Poll failed', error);
  }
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
