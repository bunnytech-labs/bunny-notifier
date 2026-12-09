import { storage } from '#imports';
import type { Source } from '@/features/sources';

/** Source id → whether its list is open in the popup, once the user has toggled it. */
export const openSectionsItem = storage.defineItem<Record<string, boolean>>('local:openSections', {
  fallback: {},
});

/** Email accounts start collapsed; PagerDuty starts open, since incidents come first. */
export function isSectionOpen(source: Source, openSections: Record<string, boolean>): boolean {
  return openSections[source.id] ?? source.kind === 'pagerduty';
}

let pendingToggle = Promise.resolve();

/** Toggles run one after another, so quick clicks on several accounts don't overwrite each other. */
export function toggleSection(source: Source): Promise<void> {
  pendingToggle = pendingToggle.then(async () => {
    const openSections = await openSectionsItem.getValue();
    await openSectionsItem.setValue({ ...openSections, [source.id]: !isSectionOpen(source, openSections) });
  });
  return pendingToggle;
}

/** PagerDuty first, then email; the settings order otherwise. */
export function inListOrder(sources: Source[]): Source[] {
  return [...sources].sort((a, b) => Number(b.kind === 'pagerduty') - Number(a.kind === 'pagerduty'));
}
