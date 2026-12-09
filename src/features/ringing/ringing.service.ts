import { storage } from '#imports';
import { startRingingOffscreen, stopRingingOffscreen } from '../alerts/offscreen-audio';
import { settingsItem, sourceStatesItem } from '../sources/sources.storage';
import type { SilenceTarget } from '../messaging';
import type { SourceState } from '../sources/sources.types';
import { createQueue } from '@/utils/queue';

/** Ring updates and silences run one at a time, so a silence is never lost to a ring update reading before it. */
const inOrder = createQueue();
import { pruneSilenced, ringingIncidents, type SilencedIncidents } from './ringing';

export const silencedIncidentsItem = storage.defineItem<SilencedIncidents>('local:silencedIncidents', {
  fallback: {},
});

/**
 * Starts the ring while a triggered incident needs attention, and stops it once none does. A check passes
 * its fresh states, so the ring follows them even if storing them failed.
 */
export function syncRinging(statesNow?: Record<string, SourceState>): Promise<void> {
  return inOrder(() => applyRinging(statesNow));
}

async function applyRinging(statesNow?: Record<string, SourceState>): Promise<void> {
  const [{ sources }, states, silenced] = await Promise.all([
    settingsItem.getValue(),
    statesNow ?? sourceStatesItem.getValue(),
    silencedIncidentsItem.getValue(),
  ]);
  const kept = pruneSilenced(silenced, states);
  await silencedIncidentsItem.setValue(kept);

  const [first] = ringingIncidents(sources, states, kept);
  if (first) await startRingingOffscreen(first.source.alerts);
  else await stopRingingOffscreen();
}

/** Silences exactly the given incidents. */
export function silenceIncidents(targets: SilenceTarget[]): Promise<void> {
  return inOrder(async () => {
    const silenced = await silencedIncidentsItem.getValue();
    const next = { ...silenced };
    for (const { sourceId, itemIds } of targets) next[sourceId] = [...new Set([...(next[sourceId] ?? []), ...itemIds])];
    await silencedIncidentsItem.setValue(next);
    await applyRinging();
  });
}
