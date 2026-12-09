import { XMLParser } from 'fast-xml-parser';
import { clip, MAX_TEXT } from '@/utils/clip';
import { requestTimeout } from '@/utils/request';
import type { FeedItem, FetchResult, GmailSource } from '../sources/sources.types';

const GMAIL_ORIGIN = 'https://mail.google.com';
const NOT_SIGNED_IN = 'Not signed in to this Gmail account';

export const GMAIL_LABEL_PRESETS = [
  { value: '', label: 'Inbox' },
  { value: '^sq_ig_i_personal', label: 'Primary tab' },
  { value: '^iim', label: 'Important' },
] as const;

export interface ParsedGmailFeed {
  email?: string;
  count: number;
  items: FeedItem[];
}

export interface DetectedGmailAccount {
  accountIndex: number;
  email: string;
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  parseTagValue: false,
  // Gmail snippets carry numeric references (&#39;) and HTML entities (&hellip;).
  htmlEntities: true,
  isArray: (tagName) => tagName === 'entry',
});

export function gmailFeedUrl(accountIndex: number, label = ''): string {
  const labelPath = label ? `/${encodeURIComponent(label).replace(/%5E/gi, '^')}` : '';
  return `${GMAIL_ORIGIN}/mail/u/${accountIndex}/feed/atom${labelPath}`;
}

export function gmailInboxUrl(accountIndex: number): string {
  return `${GMAIL_ORIGIN}/mail/u/${accountIndex}/#inbox`;
}

export function gmailThreadUrl(accountIndex: number, entryLink: string): string {
  const messageId = readMessageId(entryLink);
  return messageId ? `${GMAIL_ORIGIN}/mail/u/${accountIndex}/#inbox/${messageId}` : gmailInboxUrl(accountIndex);
}

export function parseGmailFeed(xml: string, accountIndex: number): ParsedGmailFeed {
  const feed = parser.parse(xml)?.feed;
  if (!feed) throw new Error('Gmail did not return a feed');

  const entries: GmailEntry[] = feed.entry ?? [];
  const fullCount = Number.parseInt(text(feed.fullcount), 10);
  return {
    email: extractEmail(text(feed.title)),
    count: Number.isNaN(fullCount) ? entries.length : fullCount,
    items: entries.map((entry) => toFeedItem(entry, accountIndex)),
  };
}

export async function fetchGmailFeed(accountIndex: number, label = ''): Promise<ParsedGmailFeed> {
  const response = await fetch(gmailFeedUrl(accountIndex, label), { credentials: 'include', cache: 'no-store', signal: requestTimeout() });
  if (response.status === 401 || response.status === 403) throw new Error(NOT_SIGNED_IN);
  if (!response.ok) throw new Error(`Gmail responded with ${response.status}`);

  const body = await response.text();
  if (!body.includes('<feed')) throw new Error(NOT_SIGNED_IN);
  return parseGmailFeed(body, accountIndex);
}

export async function fetchGmail(source: GmailSource): Promise<FetchResult> {
  const feed = await fetchGmailFeed(source.accountIndex, source.label);
  return {
    items: feed.items,
    count: feed.count,
    accountLabel: feed.email,
    homeUrl: gmailInboxUrl(source.accountIndex),
  };
}

/** Walks mail/u/0, u/1, … until an index fails or repeats an account already found. */
export async function detectGmailAccounts(maxAccounts = 10): Promise<DetectedGmailAccount[]> {
  const found: DetectedGmailAccount[] = [];
  for (let accountIndex = 0; accountIndex < maxAccounts; accountIndex++) {
    const email = await fetchGmailFeed(accountIndex).then((feed) => feed.email, () => undefined);
    if (!email || found.some((account) => account.email === email)) break;
    found.push({ accountIndex, email });
  }
  return found;
}

interface GmailEntry {
  id?: unknown;
  title?: unknown;
  summary?: unknown;
  issued?: unknown;
  modified?: unknown;
  link?: { href?: string };
  author?: { name?: unknown; email?: unknown };
}

function toFeedItem(entry: GmailEntry, accountIndex: number): FeedItem {
  const link = entry.link?.href ?? '';
  return {
    id: text(entry.id) || link,
    title: clip(text(entry.title) || '(no subject)', MAX_TEXT.title),
    author: clip(text(entry.author?.name) || text(entry.author?.email) || 'Unknown sender', MAX_TEXT.name),
    authorEmail: text(entry.author?.email).slice(0, MAX_TEXT.name) || undefined,
    snippet: clip(text(entry.summary), MAX_TEXT.snippet),
    url: gmailThreadUrl(accountIndex, link),
    timestamp: text(entry.issued) || text(entry.modified),
    urgent: false,
    threadId: readMessageId(link) ?? undefined,
  };
}

function text(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (value && typeof value === 'object' && '#text' in value) return text(value['#text']);
  return '';
}

function extractEmail(title: string): string | undefined {
  return title.match(/[^\s'"]+@[^\s'"]+/)?.[0];
}

/** Gmail's message ids are short hex strings; anything else is not used in a link or an action. */
function readMessageId(link: string): string | null {
  try {
    const id = new URL(link).searchParams.get('message_id');
    return id && /^[\w-]{1,64}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
