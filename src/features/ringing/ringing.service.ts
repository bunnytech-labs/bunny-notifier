import { storage } from '#imports';
import { startRingingOffscreen, stopRingingOffscreen } from '../alerts/offscreen-audio';
import { settingsItem, sourceStatesItem } from '../sources/sources.storage';
import { pruneSilenced, ringingIncidents, type SilencedIncidents } from './ringing';

export const silencedIncidentsItem = storage.defineItem<SilencedIncidents>('local:silencedIncidents', {
  fallback: {},
});

/** Starts the ring while a triggered incident needs attention, and stops it once none does. */
export async function syncRinging(): Promise<void> {
  const [{ sources }, states, silenced] = await Promise.all([
    settingsItem.getValue(),
    sourceStatesItem.getValue(),
    silencedIncidentsItem.getValue(),
  ]);
  const kept = pruneSilenced(silenced, states);
  await silencedIncidentsItem.setValue(kept);

  const [first] = ringingIncidents(sources, states, kept);
  if (first) await startRingingOffscreen(first.source.alerts);
  else await stopRingingOffscreen();
}

/** Silences the given incidents, or every incident ringing right now when none are given. */
export async function silenceIncidents(target?: { sourceId: string; itemIds: string[] }): Promise<void> {
  const [{ sources }, states, silenced] = await Promise.all([
    settingsItem.getValue(),
    sourceStatesItem.getValue(),
    silencedIncidentsItem.getValue(),
  ]);
  const toSilence = target
    ? [target]
    : Object.entries(
        Object.groupBy(ringingIncidents(sources, states, silenced), ({ source }) => source.id),
      ).map(([sourceId, incidents]) => ({ sourceId, itemIds: (incidents ?? []).map(({ item }) => item.id) }));

  const next = { ...silenced };
  for (const { sourceId, itemIds } of toSilence) next[sourceId] = [...new Set([...(next[sourceId] ?? []), ...itemIds])];
  await silencedIncidentsItem.setValue(next);
  await syncRinging();
}
