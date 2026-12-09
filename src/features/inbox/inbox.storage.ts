import { storage } from '#imports';

/** Accounts whose list is open in the popup; every account starts collapsed. */
export const expandedSourcesItem = storage.defineItem<string[]>('local:expandedSources', {
  fallback: [],
});

let pendingToggle = Promise.resolve();

/** Toggles run one after another, so quick clicks on several accounts don't overwrite each other. */
export function toggleExpanded(sourceId: string): Promise<void> {
  pendingToggle = pendingToggle.then(async () => {
    const expanded = await expandedSourcesItem.getValue();
    await expandedSourcesItem.setValue(
      expanded.includes(sourceId) ? expanded.filter((id) => id !== sourceId) : [...expanded, sourceId],
    );
  });
  return pendingToggle;
}
