import { browser } from 'wxt/browser';
import { requestTimeout } from '@/utils/request';

/**
 * Archive and mark-as-read through Gmail's own web endpoint, using the browser's Gmail session.
 * Undocumented by Google; matches what maintained open-source Gmail checkers send (Nov 2026):
 * POST /mail/u/N/s/?ik=…&at=… with an `s_jr` JSON body, where ik is read from Gmail's page
 * and at is the GMAIL_AT cookie.
 */
const GMAIL_ORIGIN = 'https://mail.google.com';
const ACTION_CODES = { archive: 1, markRead: 3 } as const;
const MAX_REDIRECT_HOPS = 5;
const ID_KEY_TTL_MS = 5 * 60_000;
const OPEN_GMAIL_FIRST = 'Open Gmail for this account once, then try again';

export type GmailAction = keyof typeof ACTION_CODES;

const idKeys = new Map<number, { value: string; expires: number }>();

export async function runGmailAction(accountIndex: number, action: GmailAction, threadIds: string[]): Promise<void> {
  if (threadIds.length === 0) return;
  const [ik, at] = await Promise.all([readIdKey(accountIndex), readActionToken(accountIndex)]);
  const params = new URLSearchParams({ v: 'or', ik, at, subui: 'chrome', hl: 'en', ts: String(Date.now()) });
  const body = new FormData();
  body.append('s_jr', actionRequestBody(ik, ACTION_CODES[action], threadIds));

  const response = await fetch(`${GMAIL_ORIGIN}/mail/u/${accountIndex}/s/?${params}`, {
    method: 'POST',
    credentials: 'include',
    body,
    signal: requestTimeout(),
  });
  const text = await response.text();
  const problem = gmailActionProblem(response.status, text);
  if (problem) {
    idKeys.delete(accountIndex);
    throw new Error(problem);
  }
}

export function actionRequestBody(ik: string, code: number, threadIds: string[]): string {
  const sync = [null, null, null, null, null, null, [null, true, false]];
  return JSON.stringify([
    null,
    [...threadIds.map((id) => [null, null, null, [null, code, id, id, 'l:all', [], [], []]]), sync, sync],
    2,
    null,
    null,
    null,
    ik,
  ]);
}

/** Gmail answers 200 even when it refuses, so the body is checked for its error tuple. */
export function gmailActionProblem(status: number, body: string): string | undefined {
  if (body.includes('/spreauth')) return 'Gmail wants you to confirm it is you: open Gmail, then try again';
  if (status === 401 || status === 403) return 'Not signed in to this Gmail account';
  if (status < 200 || status >= 300) return `Gmail responded with ${status}`;
  const error = findErrorTuple(body);
  if (error) return `Gmail refused: ${error}. ${OPEN_GMAIL_FIRST}`;
  return undefined;
}

export function extractIdKey(html: string): string | undefined {
  return html.match(/\bID_KEY\s*=\s*['"]([\w-]{1,64})['"]/)?.[1];
}

/** The target of a `<meta http-equiv="refresh">`; tags are found first, so no pattern can backtrack across the page. */
export function extractRefreshUrl(html: string): string | undefined {
  for (const [tag] of html.matchAll(/<meta\b[^<>]*>/gi)) {
    if (!/\bhttp-equiv=["']?refresh\b/i.test(tag)) continue;
    return /\bcontent=["'][^"'<>]*?url=([^"'<>\s]+)/i.exec(tag)?.[1]?.replace(/&amp;/g, '&');
  }
  return undefined;
}

/** Only Gmail's own mail pages are followed, so the session and its tokens never leave mail.google.com/mail. */
function nextGmailPage(next: string, current: string): string | undefined {
  try {
    const url = new URL(next, current);
    return url.origin === GMAIL_ORIGIN && url.pathname.startsWith('/mail/') ? url.href : undefined;
  } catch {
    return undefined;
  }
}

async function readIdKey(accountIndex: number): Promise<string> {
  const cached = idKeys.get(accountIndex);
  if (cached && cached.expires > Date.now()) return cached.value;

  let url = `${GMAIL_ORIGIN}/mail/u/${accountIndex}/s/`;
  for (let hop = 0; hop < MAX_REDIRECT_HOPS; hop++) {
    const response = await fetch(url, { credentials: 'include', cache: 'no-store', signal: requestTimeout() });
    if (!response.ok) break;
    const html = await response.text();
    const idKey = extractIdKey(html);
    if (idKey) {
      idKeys.set(accountIndex, { value: idKey, expires: Date.now() + ID_KEY_TTL_MS });
      return idKey;
    }
    const next = extractRefreshUrl(html);
    const nextUrl = next && nextGmailPage(next, url);
    if (!nextUrl) break;
    url = nextUrl;
  }
  throw new Error(OPEN_GMAIL_FIRST);
}

async function readActionToken(accountIndex: number): Promise<string> {
  const cookie = await browser.cookies.get({ name: 'GMAIL_AT', url: `${GMAIL_ORIGIN}/mail/u/${accountIndex}/` });
  if (!cookie?.value) throw new Error(OPEN_GMAIL_FIRST);
  return cookie.value;
}

/** Finds `[null, "<message>", <code>]` in Gmail's `)]}'`-prefixed, length-chunked JSON reply. */
function findErrorTuple(body: string): string | undefined {
  const chunks = body.replace(/^\)\]\}'\s*/, '').split(/(?<=^|\])\d+&(?=\[)/);
  for (const chunk of chunks) {
    const parsed = parseJson(chunk);
    const operations: unknown[] = Array.isArray(parsed) && Array.isArray(parsed[1]) ? parsed[1] : [];
    for (const operation of operations) {
      const error = Array.isArray(operation) ? operation[1] : undefined;
      if (Array.isArray(error) && typeof error[1] === 'string' && typeof error[2] === 'number') return error[1];
    }
  }
  return undefined;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
