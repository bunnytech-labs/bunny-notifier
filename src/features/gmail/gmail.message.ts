/** The text of one email, from Gmail's print view, read with the browser's Gmail session. */
export async function fetchMessageText(accountIndex: number, threadId: string): Promise<string | undefined> {
  const url = `https://mail.google.com/mail/u/${accountIndex}/?ui=2&view=pt&dsqt=1&search=all&msg=${encodeURIComponent(threadId)}`;
  const response = await fetch(url, { credentials: 'include', cache: 'no-store' });
  if (!response.ok) throw new Error(`Gmail could not show the email (${response.status})`);
  return onlyMessageText(await response.text());
}

const MESSAGE_TABLE = /<table\b[^>]*\bclass=["']?message\b[^>]*>/gi;

/**
 * The print view lists every message of the thread. Only a thread of one message is read, so the text
 * surely belongs to this email; a sign-in page or a longer thread gives undefined.
 */
export function onlyMessageText(html: string): string | undefined {
  const messages = html.split(MESSAGE_TABLE).slice(1);
  return messages.length === 1 ? htmlToText(messages[0]!) : undefined;
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:nbsp|#160);/g, ' ')
    .replace(/&(?:num|#35);/g, '#')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}
