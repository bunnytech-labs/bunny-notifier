import { browser } from 'wxt/browser';
import { registerNotificationHandlers } from '@/features/alerts';
import { detectGmailAccounts } from '@/features/gmail';
import { POLL_ALARM, pollAll, schedulePolling, sourcesWithNewList, startOver } from '@/features/polling';
import { silenceIncidents } from '@/features/ringing';
import { createGmailSource, settingsItem } from '@/features/sources';
import { markAllRead, runQuickAction } from '@/features/actions';
import { isBackgroundRequest, isFromOwnPage, type BackgroundRequest, type BackgroundResponse } from '@/features/messaging';

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    void (reason === 'install' ? addSignedInGmailAccounts() : startPolling());
  });
  browser.runtime.onStartup.addListener(() => void startPolling());
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === POLL_ALARM) void pollAll();
  });
  settingsItem.watch((settings, previous) => {
    startOver(sourcesWithNewList(settings.sources, previous?.sources));
    void startPolling();
  });
  registerNotificationHandlers();
  cancelGmailPasswordPrompts();

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!isFromOwnPage(sender) || !isBackgroundRequest(message)) return false;
    handleRequest(message)
      .catch((error: unknown): BackgroundResponse => ({ ok: false, error: error instanceof Error ? error.message : String(error) }))
      .then(sendResponse);
    return true;
  });

  void schedulePolling();
});

async function handleRequest(request: BackgroundRequest): Promise<BackgroundResponse> {
  switch (request.type) {
    case 'poll-now':
      await pollAll();
      return { ok: true };
    case 'quick-action':
      return runQuickAction(request.sourceId, request.itemId);
    case 'mark-all-read':
      return markAllRead(request.sourceId);
    case 'silence':
      await silenceIncidents(request.targets);
      return { ok: true };
  }
}

async function startPolling(): Promise<void> {
  await schedulePolling();
  await pollAll();
}

/** First install: watch every Gmail account signed in to this browser, or account 0 as a start. */
async function addSignedInGmailAccounts(): Promise<void> {
  const accounts = await detectGmailAccounts();
  const sources = accounts.length
    ? accounts.map(({ accountIndex, email }) => createGmailSource(accountIndex, email))
    : [createGmailSource(0)];
  const settings = await settingsItem.getValue();
  await settingsItem.setValue({ ...settings, sources: [...settings.sources, ...sources] });
}

/**
 * A signed-out Gmail feed answers 401 with a Basic-auth challenge, which would make Chrome ask
 * for a password every check. Cancel the challenge for this extension's own requests only.
 */
function cancelGmailPasswordPrompts(): void {
  const ownOrigin = new URL(browser.runtime.getURL('/')).origin;
  browser.webRequest.onAuthRequired.addListener(
    (details) => ((details as { initiator?: string }).initiator === ownOrigin ? { cancel: true } : {}),
    { urls: ['https://mail.google.com/*'], tabId: -1 },
    ['blocking'],
  );
}
