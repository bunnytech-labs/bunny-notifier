import { requestTimeout } from '@/utils/request';

/** Reminder emails are short; anything past this is not read, so a huge email costs no more. */
const MAX_PRINT_VIEW_CHARS = 512 * 1024;
const MESSAGE_TABLE = /<table\b[^<>]*\bclass=["']?message\b[^<>]*>/gi;
const SCRIPT_OR_STYLE_TAG = /<\/?(?:script|style)\b[^<>]*>/gi;
const LINK_TAG = /<a\b[^<>]*?\bhref=["']([^"'<>]*)["'][^<>]*>/gi;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', num: '#' };

/** The text of one email, from Gmail's print view, read with the browser's Gmail session. */
export async function fetchMessageText(accountIndex: number, threadId: string): Promise<string | undefined> {
  const url = `https://mail.google.com/mail/u/${accountIndex}/?ui=2&view=pt&dsqt=1&search=all&msg=${encodeURIComponent(threadId)}`;
  const response = await fetch(url, { credentials: 'include', cache: 'no-store', signal: requestTimeout() });
  if (!response.ok) throw new Error(`Gmail could not show the email (${response.status})`);
  return onlyMessageText((await response.text()).slice(0, MAX_PRINT_VIEW_CHARS));
}

/**
 * The print view lists every message of the thread. Only a thread of one message is read, so the text
 * surely belongs to this email; a sign-in page or a longer thread gives undefined.
 */
export function onlyMessageText(html: string): string | undefined {
  const messages = html.split(MESSAGE_TABLE).slice(1);
  return messages.length === 1 ? htmlToText(messages[0]!) : undefined;
}

/**
 * Plain text followed by the email's link targets, in one linear pass per step whatever the email's
 * markup: no step can backtrack.
 */
function htmlToText(html: string): string {
  const content = html
    .split(SCRIPT_OR_STYLE_TAG)
    .filter((_, index) => index % 2 === 0)
    .join(' ');
  const links = [...content.matchAll(LINK_TAG)].map((match) => match[1]);
  return [content.replace(/<[^<>]*>/g, ' '), ...links]
    .join(' ')
    .replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (entity, name: string) => decodeEntity(name) ?? entity)
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeEntity(name: string): string | undefined {
  if (!name.startsWith('#')) return ENTITIES[name.toLowerCase()];
  const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : undefined;
}
