import { fakeBrowser } from 'wxt/testing/fake-browser';
import { beforeEach, describe, expect, it } from 'vitest';
import { createGmailSource, createPagerDutySource } from '@/features/sources';
import { inListOrder, isSectionOpen, openSectionsItem, toggleSection } from './inbox.storage';

const gmail = createGmailSource(0);
const otherGmail = createGmailSource(1);
const pagerDuty = createPagerDutySource();

describe('sections in the popup', () => {
  beforeEach(() => fakeBrowser.reset());

  it('starts email collapsed and PagerDuty open, then remembers each toggle', async () => {
    expect(isSectionOpen(gmail, {})).toBe(false);
    expect(isSectionOpen(pagerDuty, {})).toBe(true);

    await toggleSection(gmail);
    await toggleSection(pagerDuty);
    const saved = await openSectionsItem.getValue();
    expect([isSectionOpen(gmail, saved), isSectionOpen(pagerDuty, saved)]).toEqual([true, false]);

    await toggleSection(gmail);
    expect(isSectionOpen(gmail, await openSectionsItem.getValue())).toBe(false);
  });

  it('keeps every section opened in a burst of clicks', async () => {
    await Promise.all([gmail, otherGmail].map((source) => toggleSection(source)));
    const saved = await openSectionsItem.getValue();
    expect([isSectionOpen(gmail, saved), isSectionOpen(otherGmail, saved)]).toEqual([true, true]);
  });

  it('lists PagerDuty before email, otherwise in settings order', () => {
    expect(inListOrder([gmail, pagerDuty, otherGmail])).toEqual([pagerDuty, gmail, otherGmail]);
  });
});
