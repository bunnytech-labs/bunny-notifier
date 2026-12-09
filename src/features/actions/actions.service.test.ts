import { fakeBrowser } from 'wxt/testing/fake-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gmailEntryXml, gmailFeedXml } from '@/test/fixtures';
import { createGmailSource, createPagerDutySource } from '../sources/sources.factory';
import { settingsItem, sourceStatesItem } from '../sources/sources.storage';
import type { FeedItem } from '../sources/sources.types';
import { markAllRead, runQuickAction } from './actions.service';
import { handledItemsItem, withoutHandled } from './handled.storage';

const { runGmailAction, resolveIncident, startRingingOffscreen, stopRingingOffscreen } = vi.hoisted(() => ({
  runGmailAction: vi.fn(),
  resolveIncident: vi.fn(),
  startRingingOffscreen: vi.fn(),
  stopRingingOffscreen: vi.fn(),
}));
vi.mock('../gmail/gmail.actions', () => ({ runGmailAction }));
vi.mock('../pagerduty/pagerduty.api', () => ({ resolveIncident }));
vi.mock('../alerts/offscreen-audio', () => ({ startRingingOffscreen, stopRingingOffscreen }));

const item = (id: string, threadId = `${id}-hex`): FeedItem => ({
  id,
  threadId,
  title: id,
  author: 'Jane',
  snippet: '',
  url: 'https://mail.google.com/mail/u/0/#inbox/x',
  timestamp: '2026-12-09T09:00:00Z',
  urgent: false,
});

async function setUp(quickAction: 'archive' | 'markRead') {
  const source = { ...createGmailSource(0), quickAction };
  await settingsItem.setValue({ pollMinutes: 1, sources: [source] });
  await sourceStatesItem.setValue({ [source.id]: { items: [item('a'), item('b')], count: 7 } });
  return source;
}

describe('runQuickAction', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    runGmailAction.mockReset();
  });

  it('archives and marks read, then hides the email and lowers the counts', async () => {
    const source = await setUp('archive');

    expect(await runQuickAction(source.id, 'a')).toEqual({ ok: true });

    expect(runGmailAction.mock.calls).toEqual([
      [0, 'archive', ['a-hex']],
      [0, 'markRead', ['a-hex']],
    ]);
    const state = (await sourceStatesItem.getValue())[source.id];
    expect(state?.items.map((entry) => entry.id)).toEqual(['b']);
    expect(state?.count).toBe(6);
    expect(await fakeBrowser.action.getBadgeText({})).toBe('6');
    expect(Object.keys((await handledItemsItem.getValue())[source.id] ?? {})).toEqual(['a']);
  });

  it('only marks read when the account is set to', async () => {
    const source = await setUp('markRead');
    await runQuickAction(source.id, 'b');
    expect(runGmailAction.mock.calls).toEqual([[0, 'markRead', ['b-hex']]]);
  });

  it('keeps the email and reports Gmail refusing', async () => {
    const source = await setUp('archive');
    runGmailAction.mockRejectedValueOnce(new Error('Gmail refused: Invalid action token'));

    expect(await runQuickAction(source.id, 'a')).toEqual({ ok: false, error: 'Gmail refused: Invalid action token' });
    expect((await sourceStatesItem.getValue())[source.id]?.items).toHaveLength(2);
  });
});

describe('markAllRead', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    runGmailAction.mockReset();
  });

  it('marks feed pages read until only handled mail is left', async () => {
    const source = await setUp('archive');
    const page1 = ['p1', 'p2'].map((id) => gmailEntryXml({ id, subject: id, issued: '2026-12-09T09:00:00Z', messageId: `${id}hex` }));
    const page2 = [gmailEntryXml({ id: 'p3', subject: 'p3', issued: '2026-12-09T08:00:00Z', messageId: 'p3hex' })];
    // The feed lags: after the last page it still lists p3, which is already handled.
    const pages = [page1, page2, page2];
    vi.stubGlobal('fetch', vi.fn(async () => new Response(gmailFeedXml('me@example.com', pages.shift() ?? []))));

    expect(await markAllRead(source.id)).toEqual({ ok: true });

    expect(runGmailAction.mock.calls).toEqual([
      [0, 'markRead', ['p1hex', 'p2hex']],
      [0, 'markRead', ['p3hex']],
    ]);
    vi.unstubAllGlobals();
  });

  it('leaves mail newer than anything the list showed unread, so it still alerts', async () => {
    const source = await setUp('archive');
    await sourceStatesItem.setValue({ [source.id]: { items: [{ ...item('seen'), timestamp: '2026-12-09T09:00:00Z' }], count: 1 } });
    const entries = [
      gmailEntryXml({ id: 'late', subject: 'late', issued: '2026-12-09T09:05:00Z', messageId: 'latehex' }),
      gmailEntryXml({ id: 'seen', subject: 'seen', issued: '2026-12-09T09:00:00Z', messageId: 'seenhex' }),
    ];
    vi.stubGlobal('fetch', vi.fn(async () => new Response(gmailFeedXml('me@example.com', entries))));

    expect(await markAllRead(source.id)).toEqual({ ok: true });

    expect(runGmailAction.mock.calls).toEqual([[0, 'markRead', ['seenhex']]]);
    vi.unstubAllGlobals();
  });

  it('refuses when another Google account now sits at the index the list showed', async () => {
    const source = await setUp('archive');
    await sourceStatesItem.setValue({ [source.id]: { items: [item('a')], count: 1, accountLabel: 'work@example.com' } });
    const entries = [gmailEntryXml({ id: 'a', subject: 'a', issued: '2026-12-09T09:00:00Z', messageId: 'ahex' })];
    vi.stubGlobal('fetch', vi.fn(async () => new Response(gmailFeedXml('personal@example.com', entries))));

    expect(await markAllRead(source.id)).toMatchObject({ ok: false, error: expect.stringContaining('account changed') });
    expect(runGmailAction).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('withoutHandled', () => {
  it('hides recently handled items and lowers the count', () => {
    const now = Date.parse('2026-12-09T10:00:00Z');
    const result = { items: [item('a'), item('b'), item('c')], count: 30, homeUrl: 'https://mail.google.com' };
    const handled = { a: now - 60_000, b: now - 60 * 60_000 };

    const visible = withoutHandled(result, handled, now);

    expect(visible.items.map((entry) => entry.id)).toEqual(['b', 'c']);
    expect(visible.count).toBe(29);
  });

  it('shows a conversation again once it gains a message after it was handled', () => {
    const now = Date.parse('2026-12-09T10:00:00Z');
    const grown = { ...item('a'), timestamp: '2026-12-09T09:59:30Z' };
    const result = { items: [grown], count: 1, homeUrl: 'https://mail.google.com' };

    expect(withoutHandled(result, { a: now - 60_000 }, now).items).toEqual([grown]);
    expect(withoutHandled(result, { constructor: now }, now).items).toEqual([grown]);
  });
});

describe('Done on an incident', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    resolveIncident.mockReset();
    stopRingingOffscreen.mockReset();
  });

  async function setUpIncident() {
    const source = { ...createPagerDutySource(), apiToken: 'token' };
    const triggered = { ...item('P1'), threadId: undefined, urgent: true, status: 'triggered' };
    await settingsItem.setValue({ pollMinutes: 1, sources: [source] });
    await sourceStatesItem.setValue({ [source.id]: { items: [triggered, { ...item('P2'), threadId: undefined }], count: 2 } });
    return source;
  }

  it('resolves it in PagerDuty, hides it and stops the ring when nothing else is triggered', async () => {
    const source = await setUpIncident();

    expect(await runQuickAction(source.id, 'P1')).toEqual({ ok: true });

    expect(resolveIncident).toHaveBeenCalledWith(expect.objectContaining({ id: source.id }), 'P1');
    expect((await sourceStatesItem.getValue())[source.id]?.items.map((entry) => entry.id)).toEqual(['P2']);
    expect(Object.keys((await handledItemsItem.getValue())[source.id] ?? {})).toEqual(['P1']);
    expect(stopRingingOffscreen).toHaveBeenCalled();
  });

  it('keeps the incident and passes on why PagerDuty refused', async () => {
    const source = await setUpIncident();
    resolveIncident.mockRejectedValueOnce(new Error("PagerDuty refused: this token can't resolve this incident (read-only, or no access to it)"));

    expect(await runQuickAction(source.id, 'P1')).toEqual({
      ok: false,
      error: "PagerDuty refused: this token can't resolve this incident (read-only, or no access to it)",
    });
    expect((await sourceStatesItem.getValue())[source.id]?.items).toHaveLength(2);
  });
});
