import { browser } from 'wxt/browser';

export type BackgroundRequest =
  | { type: 'poll-now' }
  | { type: 'quick-action'; sourceId: string; itemId: string }
  | { type: 'mark-all-read'; sourceId: string };

export interface BackgroundResponse {
  ok: boolean;
  error?: string;
}

const REQUEST_TYPES = new Set<BackgroundRequest['type']>(['poll-now', 'quick-action', 'mark-all-read']);

export function isBackgroundRequest(message: unknown): message is BackgroundRequest {
  const type = (message as Partial<BackgroundRequest> | undefined)?.type;
  return !!type && REQUEST_TYPES.has(type);
}

async function sendToBackground(request: BackgroundRequest): Promise<BackgroundResponse> {
  return (await browser.runtime.sendMessage(request)) ?? { ok: false, error: 'No response from the background' };
}

/** Asks the background to check every source now; resolves when the check is stored. */
export function requestPollNow(): Promise<BackgroundResponse> {
  return sendToBackground({ type: 'poll-now' });
}

/** Archives or marks the email as read, as the account is set up to. */
export function requestQuickAction(sourceId: string, itemId: string): Promise<BackgroundResponse> {
  return sendToBackground({ type: 'quick-action', sourceId, itemId });
}

export function requestMarkAllRead(sourceId: string): Promise<BackgroundResponse> {
  return sendToBackground({ type: 'mark-all-read', sourceId });
}
