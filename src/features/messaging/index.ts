import { browser, type Browser } from 'wxt/browser';

/** Incidents of one PagerDuty source to stop ringing for. */
export interface SilenceTarget {
  sourceId: string;
  itemIds: string[];
}

export type BackgroundRequest =
  | { type: 'poll-now' }
  | { type: 'quick-action'; sourceId: string; itemId: string }
  | { type: 'mark-all-read'; sourceId: string }
  | { type: 'silence'; targets: SilenceTarget[] };

export interface BackgroundResponse {
  ok: boolean;
  error?: string;
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every(isString);

/** Checks every field, so a malformed message can never reach an action. */
export function isBackgroundRequest(message: unknown): message is BackgroundRequest {
  const request = message as Record<string, unknown> | null | undefined;
  switch (request?.type) {
    case 'poll-now':
      return true;
    case 'quick-action':
      return isString(request.sourceId) && isString(request.itemId);
    case 'mark-all-read':
      return isString(request.sourceId);
    case 'silence':
      return (
        Array.isArray(request.targets) &&
        request.targets.every((target: Partial<SilenceTarget>) => isString(target?.sourceId) && isStringList(target?.itemIds))
      );
    default:
      return false;
  }
}

/** Only this extension's own pages and worker send messages; never a web page or another extension. */
export function isFromOwnPage(sender: Browser.runtime.MessageSender): boolean {
  return sender.id === browser.runtime.id && !!sender.url?.startsWith(browser.runtime.getURL('/'));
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

/** Stops the ring for exactly these incidents; ones that trigger later still ring. */
export function requestSilence(targets: SilenceTarget[]): Promise<BackgroundResponse> {
  return sendToBackground({ type: 'silence', targets });
}

export function requestMarkAllRead(sourceId: string): Promise<BackgroundResponse> {
  return sendToBackground({ type: 'mark-all-read', sourceId });
}
