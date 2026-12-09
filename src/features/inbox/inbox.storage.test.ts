import { fakeBrowser } from 'wxt/testing/fake-browser';
import { beforeEach, describe, expect, it } from 'vitest';
import { expandedSourcesItem, toggleExpanded } from './inbox.storage';

describe('toggleExpanded', () => {
  beforeEach(() => fakeBrowser.reset());

  it('starts with every account collapsed and remembers the ones opened', async () => {
    expect(await expandedSourcesItem.getValue()).toEqual([]);

    await toggleExpanded('gmail-1');
    await toggleExpanded('pagerduty-1');
    expect(await expandedSourcesItem.getValue()).toEqual(['gmail-1', 'pagerduty-1']);

    await toggleExpanded('gmail-1');
    expect(await expandedSourcesItem.getValue()).toEqual(['pagerduty-1']);
  });
});

describe('toggleExpanded under quick clicks', () => {
  beforeEach(() => fakeBrowser.reset());

  it('keeps every account opened in a burst', async () => {
    await Promise.all(['a', 'b', 'c'].map((id) => toggleExpanded(id)));
    expect(await expandedSourcesItem.getValue()).toEqual(['a', 'b', 'c']);
  });
});
