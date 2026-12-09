import { browser } from 'wxt/browser';

export interface PollNowRequest {
  type: 'poll-now';
}

export function isBackgroundRequest(message: unknown): message is PollNowRequest {
  return (message as Partial<PollNowRequest> | undefined)?.type === 'poll-now';
}

/** Asks the background to check every source now; resolves when the check is stored. */
export async function requestPollNow(): Promise<void> {
  const request: PollNowRequest = { type: 'poll-now' };
  await browser.runtime.sendMessage(request);
}
