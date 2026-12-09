import { storage } from '#imports';
import type { FetchResult } from '../sources/sources.types';
import { createQueue } from '@/utils/queue';

/** Hides are added and expired one change at a time, so two sources hiding at once keep both. */
const inOrder = createQueue();

/** Gmail's feed can keep listing archived or read mail for a while, so handled items stay hidden this long. */
const HIDE_FOR_MS = 15 * 60_000;

/** Source id → item id → when it was archived or marked read. */
export const handledItemsItem = storage.defineItem<Record<string, Record<string, number>>>('local:handledItems', {
  fallback: {},
});

export function rememberHandled(sourceId: string, itemIds: string[], now = Date.now()): Promise<void> {
  return inOrder(async () => {
    const handled = await handledItemsItem.getValue();
    const forSource = { ...handled[sourceId] };
    for (const id of itemIds) forSource[id] = now;
    await handledItemsItem.setValue({ ...handled, [sourceId]: forSource });
  });
}

/**
 * Drops recently handled items from a fetch result, and from its count. A Gmail conversation that gained
 * a message after it was handled keeps its id but not its time, so it shows again.
 */
export function withoutHandled(
  result: FetchResult,
  handled: Record<string, number> = {},
  now = Date.now(),
): FetchResult {
  const hidden = result.items.filter((item) => {
    const handledAt = Object.hasOwn(handled, item.id) ? handled[item.id]! : -Infinity;
    return now - handledAt < HIDE_FOR_MS && !(Date.parse(item.timestamp) > handledAt);
  });
  if (hidden.length === 0) return result;
  const hiddenIds = new Set(hidden.map((item) => item.id));
  return {
    ...result,
    items: result.items.filter((item) => !hiddenIds.has(item.id)),
    count: Math.max(0, result.count - hidden.length),
  };
}

export function forgetExpiredHandled(now = Date.now()): Promise<void> {
  return inOrder(() => forgetExpired(now));
}

async function forgetExpired(now: number): Promise<void> {
  const handled = await handledItemsItem.getValue();
  const kept = Object.fromEntries(
    Object.entries(handled)
      .map(([sourceId, items]) => [
        sourceId,
        Object.fromEntries(Object.entries(items).filter(([, at]) => now - at < HIDE_FOR_MS)),
      ] as const)
      .filter(([, items]) => Object.keys(items).length > 0),
  );
  await handledItemsItem.setValue(kept);
}
