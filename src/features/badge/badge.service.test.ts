import { describe, expect, it } from 'vitest';
import type { FeedItem, SourceState } from '../sources/sources.types';
import { badgeFor } from './badge.service';

const state = (count: number, overrides: Partial<SourceState> = {}): SourceState => ({ items: [], count, ...overrides });
const urgentItem = { id: 'x', urgent: true } as FeedItem;

describe('badgeFor', () => {
  it('sums the counts of working sources', () => {
    expect(badgeFor([state(3), state(4), state(5, { error: 'Not signed in' })])).toMatchObject({ text: '7', color: '#2563eb' });
  });

  it('is empty at zero and caps at 99+', () => {
    expect(badgeFor([state(0)]).text).toBe('');
    expect(badgeFor([state(150)]).text).toBe('99+');
  });

  it('turns red for triggered incidents', () => {
    expect(badgeFor([state(1, { items: [urgentItem] })]).color).toBe('#dc2626');
  });

  it('shows ! when every source fails', () => {
    expect(badgeFor([state(0, { error: 'Not signed in' })]).text).toBe('!');
  });

  it('stays red for the last incidents of a failing PagerDuty check, and says a check failed', () => {
    const badge = badgeFor([state(2), state(0, { items: [urgentItem], error: 'PagerDuty: Rate Limit Exceeded' })]);
    expect(badge).toMatchObject({ text: '2', color: '#dc2626', title: 'Bunny Notifier: 2 unread, 1 check failed' });
  });
});
