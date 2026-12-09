import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGmailSource } from '../sources/sources.factory';
import { gmailEntryXml, gmailFeedXml } from '@/test/fixtures';
import { detectGmailAccounts, fetchGmail, gmailFeedUrl, gmailThreadUrl, parseGmailFeed } from './gmail.feed';


describe('parseGmailFeed', () => {
  it('reads the account, the full unread count and each entry', () => {
    const xml = gmailFeedXml(
      'me@example.com',
      [
        gmailEntryXml({ id: 'tag:gmail.google.com,2004:1', subject: 'Quarterly &lt;report&gt;', issued: '2026-12-09T09:00:00Z', messageId: '18c1' }),
        gmailEntryXml({ id: 'tag:gmail.google.com,2004:2', subject: '12345', issued: '2026-12-09T08:00:00Z' }),
      ],
      42,
    );

    const feed = parseGmailFeed(xml, 1);

    expect(feed.email).toBe('me@example.com');
    expect(feed.count).toBe(42);
    expect(feed.items).toHaveLength(2);
    expect(feed.items[0]).toEqual({
      id: 'tag:gmail.google.com,2004:1',
      title: 'Quarterly <report>',
      author: 'Jane Doe',
      authorEmail: 'jane@example.com',
      snippet: "Let's meet & talk",
      url: 'https://mail.google.com/mail/u/1/#inbox/18c1',
      timestamp: '2026-12-09T09:00:00Z',
      urgent: false,
      threadId: '18c1',
    });
    expect(feed.items[1]?.title).toBe('12345');
  });

  it('handles a single entry and an empty inbox', () => {
    const single = gmailFeedXml('me@example.com', [gmailEntryXml({ id: 'a', subject: 'Hi', issued: '2026-12-09T09:00:00Z' })]);
    expect(parseGmailFeed(single, 0).items).toHaveLength(1);

    const empty = parseGmailFeed(gmailFeedXml('me@example.com', []), 0);
    expect(empty).toEqual({ email: 'me@example.com', count: 0, items: [] });
  });

  it("keeps a sender's subject and name to a length the list can show and storage can afford", () => {
    const entry = gmailEntryXml({ id: 'a', subject: 'S'.repeat(5000), issued: '2026-12-09T09:00:00Z', from: { name: '&lt;'.repeat(30000), email: 'x@example.com' } });
    const [item] = parseGmailFeed(gmailFeedXml('me@example.com', [entry]), 0).items;
    expect(item!.title.length).toBe(1000);
    expect(item!.author.length).toBe(200);
  });

  it('rejects a page that is not a feed', () => {
    expect(() => parseGmailFeed('<html><body>Sign in</body></html>', 0)).toThrow('Gmail did not return a feed');
  });
});

describe('Gmail URLs', () => {
  it('builds the feed URL for an account and label', () => {
    expect(gmailFeedUrl(0)).toBe('https://mail.google.com/mail/u/0/feed/atom');
    expect(gmailFeedUrl(2, '^sq_ig_i_personal')).toBe('https://mail.google.com/mail/u/2/feed/atom/^sq_ig_i_personal');
    expect(gmailFeedUrl(0, 'my label')).toBe('https://mail.google.com/mail/u/0/feed/atom/my%20label');
  });

  it('falls back to the inbox when a link has no message id', () => {
    expect(gmailThreadUrl(3, 'not a url')).toBe('https://mail.google.com/mail/u/3/#inbox');
  });
});

describe('fetchGmail', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends cookies and returns the feed', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(gmailFeedXml('me@example.com', [], 3)));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchGmail(createGmailSource(1));

    expect(fetchMock).toHaveBeenCalledWith('https://mail.google.com/mail/u/1/feed/atom', expect.objectContaining({ credentials: 'include' }));
    expect(result).toMatchObject({ count: 3, accountLabel: 'me@example.com', homeUrl: 'https://mail.google.com/mail/u/1/#inbox' });
  });

  it('reports a signed-out account', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Unauthorized', { status: 401 })));
    await expect(fetchGmail(createGmailSource())).rejects.toThrow('Not signed in');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Sign in</html>')));
    await expect(fetchGmail(createGmailSource())).rejects.toThrow('Not signed in');
  });
});

describe('detectGmailAccounts', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stops at the first index that repeats an account', async () => {
    const emails = ['a@example.com', 'b@example.com', 'a@example.com'];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const index = Number(url.match(/\/u\/(\d+)\//)![1]);
        return new Response(gmailFeedXml(emails[index] ?? 'a@example.com', []));
      }),
    );

    expect(await detectGmailAccounts()).toEqual([
      { accountIndex: 0, email: 'a@example.com' },
      { accountIndex: 1, email: 'b@example.com' },
    ]);
  });
});
