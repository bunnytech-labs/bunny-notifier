import { storage } from '#imports';
import { createQueue } from '@/utils/queue';
import type { Settings, SourceState } from './sources.types';

export const DEFAULT_SETTINGS: Settings = { pollMinutes: 1, sources: [] };

export const settingsItem = storage.defineItem<Settings>('local:settings', {
  fallback: DEFAULT_SETTINGS,
});

export const sourceStatesItem = storage.defineItem<Record<string, SourceState>>('local:sourceStates', {
  fallback: {},
});

const inOrder = createQueue();

/** Changes the stored states one change at a time, so a check and a click never write back each other's stale copy. */
export function updateSourceStates(
  change: (states: Record<string, SourceState>) => Record<string, SourceState>,
): Promise<Record<string, SourceState>> {
  return inOrder(async () => {
    const next = change(await sourceStatesItem.getValue());
    await sourceStatesItem.setValue(next);
    return next;
  });
}
