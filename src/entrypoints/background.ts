import { browser } from 'wxt/browser';
import { registerNotificationHandlers } from '@/features/alerts';
import { detectGmailAccounts } from '@/features/gmail';
import { POLL_ALARM, pollAll, schedulePolling } from '@/features/polling';
import { createGmailSource, settingsItem } from '@/features/sources';
import { isBackgroundRequest } from '@/features/messaging';

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    void (reason === 'install' ? addSignedInGmailAccounts() : startPolling());
  });
  browser.runtime.onStartup.addListener(() => void startPolling());
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === POLL_ALARM) void pollAll();
  });
  settingsItem.watch(() => void startPolling());
  registerNotificationHandlers();

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!isBackgroundRequest(message)) return false;
    pollAll().then(() => sendResponse({ ok: true }));
    return true;
  });

  void schedulePolling();
});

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
