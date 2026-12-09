import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchMessageText, onlyMessageText } from './gmail.message';

const printView = (...bodies: string[]) =>
  `<html><body><table class=bm><tr><td>Gmail</td></tr></table>${bodies
    .map((body) => `<table width=100% cellpadding=0 cellspacing=0 border=0 class=message><tr><td>${body}</td></tr></table>`)
    .join('')}</body></html>`;

describe('onlyMessageText', () => {
  it('reads the text of a one-message thread, tags and entities resolved', () => {
    const text = onlyMessageText(printView('<p>Incident <a href="https://acme.pagerduty.com/incidents/Q1">&#35;2160</a>&nbsp;Claude asks</p><style>p{}</style>'));
    expect(text).toBe('Incident #2160 Claude asks https://acme.pagerduty.com/incidents/Q1');
  });

  it('ends with the link targets, so the account an email links to can be told', () => {
    const html = `<table class="message"><tr><td><a href="https://acme.pagerduty.com/incidents/Q1?a=1&amp;b=2">Incident #42</a> Disk full</td></tr></table>`;
    expect(onlyMessageText(html)).toBe('Incident #42 Disk full https://acme.pagerduty.com/incidents/Q1?a=1&b=2');
  });

  it('stays fast on markup that would make a backtracking pattern crawl', () => {
    const hostile = `<table class="message"><tr><td>${'<script x'.repeat(20_000)}${'<a href="x" '.repeat(20_000)}Incident #1</td></tr></table>`;
    const started = performance.now();
    onlyMessageText(hostile);
    expect(performance.now() - started).toBeLessThan(500);
  });

  it('gives up on a longer thread or a page without messages', () => {
    expect(onlyMessageText(printView('Incident #1', 'Incident #2'))).toBeUndefined();
    expect(onlyMessageText('<html><body><form action="https://accounts.google.com/signin">Sign in</form></body></html>')).toBeUndefined();
  });
});

describe('fetchMessageText', () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks the account's print view for that email with the browser session", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(printView('Incident #2160')));
    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchMessageText(1, '18c0ffee')).toBe('Incident #2160');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://mail.google.com/mail/u/1/?ui=2&view=pt&dsqt=1&search=all&msg=18c0ffee');
    expect(init?.credentials).toBe('include');
  });

  it('throws when Gmail refuses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 500 })));
    await expect(fetchMessageText(0, 'x')).rejects.toThrow('500');
  });
});
