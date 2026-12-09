import { updateBadge } from '../badge/badge.service';
import { fetchGmailFeed } from '../gmail/gmail.feed';
import { runGmailAction } from '../gmail/gmail.actions';
import { resolveIncident } from '../pagerduty/pagerduty.api';
import { syncRinging } from '../ringing/ringing.service';
import type { BackgroundResponse } from '../messaging';
import { settingsItem, sourceStatesItem } from '../sources/sources.storage';
import { quickActionOf, type GmailSource } from '../sources/sources.types';
import { handledItemsItem, rememberHandled } from './handled.storage';

const MAX_MARK_ALL_ROUNDS = 10;

/** Runs a row's action: archive or mark as read for an email, Done (resolve) for an incident. */
export async function runQuickAction(sourceId: string, itemId: string): Promise<BackgroundResponse> {
  const { sources } = await settingsItem.getValue();
  const source = sources.find((candidate) => candidate.id === sourceId);
  const item = (await sourceStatesItem.getValue())[sourceId]?.items.find((candidate) => candidate.id === itemId);
  if (!source || !item) return { ok: false, error: 'This item is no longer in the list' };

  return reportFailure(async () => {
    if (source.kind === 'pagerduty') {
      await resolveIncident(source, item.id);
    } else {
      if (!item.threadId) throw new Error('This email cannot be changed from here');
      if (quickActionOf(source) === 'archive') await runGmailAction(source.accountIndex, 'archive', [item.threadId]);
      await runGmailAction(source.accountIndex, 'markRead', [item.threadId]);
    }
    await hideItems(sourceId, [itemId]);
    if (source.kind === 'pagerduty') await syncRinging();
  });
}

/**
 * Marks the account's unread email as read, 20 at a time as the feed lists them, up to the newest email
 * the list showed: mail that arrives after the user looked is left unread, so it still alerts.
 */
export async function markAllRead(sourceId: string): Promise<BackgroundResponse> {
  const source = await findGmailSource(sourceId);
  if (!source) return { ok: false, error: 'Only Gmail accounts can be marked as read' };
  const shown = (await sourceStatesItem.getValue())[sourceId]?.items ?? [];
  const newestShown = Math.max(...shown.map((item) => Date.parse(item.timestamp)).filter(Number.isFinite));

  return reportFailure(async () => {
    for (let round = 0; round < MAX_MARK_ALL_ROUNDS; round++) {
      const handled = (await handledItemsItem.getValue())[sourceId] ?? {};
      const feed = await fetchGmailFeed(source.accountIndex, source.label);
      const pending = feed.items.filter(
        (item) => item.threadId && !Object.hasOwn(handled, item.id) && Date.parse(item.timestamp) <= newestShown,
      );
      if (pending.length === 0) break;
      await runGmailAction(source.accountIndex, 'markRead', pending.map((item) => item.threadId!));
      await hideItems(sourceId, pending.map((item) => item.id));
    }
  });
}

async function findGmailSource(sourceId: string): Promise<GmailSource | undefined> {
  const { sources } = await settingsItem.getValue();
  const source = sources.find((candidate) => candidate.id === sourceId);
  return source?.kind === 'gmail' ? source : undefined;
}

/** Hides handled items now, without waiting for the next check or for Gmail's feed to catch up. */
async function hideItems(sourceId: string, itemIds: string[]): Promise<void> {
  await rememberHandled(sourceId, itemIds);
  const states = await sourceStatesItem.getValue();
  const state = states[sourceId];
  if (!state) return;

  const ids = new Set(itemIds);
  const removed = state.items.filter((item) => ids.has(item.id)).length;
  const next = {
    ...states,
    [sourceId]: { ...state, items: state.items.filter((item) => !ids.has(item.id)), count: Math.max(0, state.count - removed) },
  };
  await sourceStatesItem.setValue(next);
  await updateBadge(Object.values(next));
}

async function reportFailure(work: () => Promise<void>): Promise<BackgroundResponse> {
  try {
    await work();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
