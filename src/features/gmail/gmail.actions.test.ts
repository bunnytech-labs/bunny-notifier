import { fakeBrowser } from 'wxt/testing/fake-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  actionRequestBody,
  extractIdKey,
  extractRefreshUrl,
  gmailActionProblem,
  runGmailAction,
} from './gmail.actions';

/** The GMAIL_AT cookie as chrome.cookies.get would return it. */
function stubActionToken(value: string | undefined) {
  const cookie = value ? { value } : null;
  vi.spyOn(fakeBrowser.cookies, 'get').mockImplementation((() => Promise.resolve(cookie)) as never);
}

const OK_REPLY = `)]}'\n52&[null,[[null,null,null,[null,1]]],null,null]`;
const REFUSED_REPLY = `)]}'\n80&[null,[[null,[null,"Invalid action token",10]]],null,null]`;

describe('actionRequestBody', () => {
  it('lists one operation per thread, then the two sync markers and the id key', () => {
    const body = JSON.parse(actionRequestBody('IK', 1, ['18c1', '18c2']));
    expect(body[1]).toHaveLength(4);
    expect(body[1][0]).toEqual([null, null, null, [null, 1, '18c1', '18c1', 'l:all', [], [], []]]);
    expect(body[1][1][3]).toEqual([null, 1, '18c2', '18c2', 'l:all', [], [], []]);
    expect(body[6]).toBe('IK');
  });
});

describe('gmailActionProblem', () => {
  it('accepts a normal reply', () => {
    expect(gmailActionProblem(200, OK_REPLY)).toBeUndefined();
  });

  it('spots a refusal hidden in a 200 reply', () => {
    expect(gmailActionProblem(200, REFUSED_REPLY)).toMatch(/^Gmail refused: Invalid action token/);
  });

  it('spots re-verification, sign-out and server errors', () => {
    expect(gmailActionProblem(200, 'https://mail.google.com/mail/u/0/spreauth?x')).toMatch(/confirm it is you/);
    expect(gmailActionProblem(401, '')).toBe('Not signed in to this Gmail account');
    expect(gmailActionProblem(500, '')).toBe('Gmail responded with 500');
  });
});

describe('page parsing', () => {
  it('reads the id key and the meta refresh target', () => {
    expect(extractIdKey(`<script>var ID_KEY = "a1b2c3";</script>`)).toBe('a1b2c3');
    expect(extractRefreshUrl(`<meta http-equiv="refresh" content="0;url=/mail/mu/mp/0/?a=1&amp;b=2">`)).toBe('/mail/mu/mp/0/?a=1&b=2');
  });
});

describe('runGmailAction', () => {
  beforeEach(() => fakeBrowser.reset());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('follows Gmail redirects for the id key and posts with the action token', async () => {
    stubActionToken('AT-TOKEN');
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/mail/u/3/s/')) return new Response(`<meta http-equiv="refresh" content="0;url=/mail/mu/mp/3/">`);
      if (url.endsWith('/mail/mu/mp/3/')) return new Response(`ID_KEY = 'IK3'`);
      if (init?.method === 'POST') return new Response(OK_REPLY);
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await runGmailAction(3, 'archive', ['18c1']);

    expect(fakeBrowser.cookies.get).toHaveBeenCalledWith({ name: 'GMAIL_AT', url: 'https://mail.google.com/mail/u/3/' });
    const [postUrl, init] = fetchMock.mock.calls.at(-1)!;
    const query = new URL(postUrl).searchParams;
    expect(postUrl.startsWith('https://mail.google.com/mail/u/3/s/?')).toBe(true);
    expect([query.get('ik'), query.get('at')]).toEqual(['IK3', 'AT-TOKEN']);
    expect(JSON.parse((init!.body as FormData).get('s_jr') as string)[1][0][3][1]).toBe(1);
  });

  it('asks to open Gmail when the action token is missing', async () => {
    stubActionToken(undefined);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(`ID_KEY = 'IK'`)));
    await expect(runGmailAction(0, 'markRead', ['18c1'])).rejects.toThrow('Open Gmail for this account once');
  });

  it('reports a refusal even though Gmail answered 200', async () => {
    stubActionToken('AT');
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) =>
      new Response(init?.method === 'POST' ? REFUSED_REPLY : `ID_KEY = 'IK'`)));
    await expect(runGmailAction(1, 'markRead', ['18c1'])).rejects.toThrow('Invalid action token');
  });
});
