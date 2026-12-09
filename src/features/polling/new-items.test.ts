import { describe, expect, it } from 'vitest';
import type { FeedItem } from '../sources/sources.types';
import { findNewItems, nextBaseline } from './new-items';

const item = (id: string, timestamp: string): FeedItem => ({
  id,
  timestamp,
  title: id,
  author: 'someone',
  snippet: '',
  url: 'https://example.com',
  urgent: false,
});

const morning = item('a', '2026-12-09T09:00:00Z');
const noon = item('b', '2026-12-09T12:00:00Z');
const earlier = item('old', '2026-12-01T09:00:00Z');

describe('findNewItems', () => {
  it('reports nothing on the first check', () => {
    expect(findNewItems([morning, noon])).toEqual([]);
  });

  it('reports items that are unseen and newer than the watermark', () => {
    const baseline = nextBaseline([morning]);
    expect(findNewItems([noon, morning], baseline)).toEqual([noon]);
  });

  it('ignores old unread mail that scrolls into the feed', () => {
    const baseline = nextBaseline([morning]);
    expect(findNewItems([morning, earlier], baseline)).toEqual([]);
  });

  it('reports new items after the list was empty', () => {
    expect(findNewItems([morning], nextBaseline([]))).toEqual([morning]);
  });
});

describe('nextBaseline', () => {
  it('keeps the newest time even when items disappear', () => {
    const first = nextBaseline([noon]);
    const second = nextBaseline([], first);
    expect(second.watermark).toBe(Date.parse(noon.timestamp));
    expect(second.seenIds).toEqual(['b']);
  });

  it('caps the remembered ids, newest first', () => {
    const many = Array.from({ length: 600 }, (_, index) => item(`id-${index}`, '2026-12-09T09:00:00Z'));
    const baseline = nextBaseline(many);
    expect(baseline.seenIds).toHaveLength(500);
    expect(baseline.seenIds[0]).toBe('id-0');
  });
});
