import { browser, type Browser } from 'wxt/browser';
import { storage } from '#imports';
import { sourceDisplayName } from '../sources/sources.factory';
import type { FeedItem, Source, SourceState } from '../sources/sources.types';
import { openTabNextToCurrent } from '../../utils/open-tab';
import { isSafeUrl } from '../../utils/safe-url';
import { playSoundOffscreen } from './offscreen-audio';

const MAX_SINGLE_NOTIFICATIONS = 3;

/** Notification id → page to open when it is clicked; session storage survives worker restarts. */
const notificationUrlsItem = storage.defineItem<Record<string, string>>('session:notificationUrls', {
  fallback: {},
});

export async function alertNewItems(source: Source, state: SourceState, newItems: FeedItem[]): Promise<void> {
  if (newItems.length === 0) return;
  await Promise.all([
    source.alerts.desktop ? showNotifications(source, state, newItems) : undefined,
    playSoundOffscreen(source.alerts),
  ]);
}

export function registerNotificationHandlers(): void {
  browser.notifications.onClicked.addListener((notificationId) => void openNotification(notificationId));
  browser.notifications.onClosed.addListener((notificationId) => void forgetNotification(notificationId));
}


async function showNotifications(source: Source, state: SourceState, newItems: FeedItem[]): Promise<void> {
  const context = sourceDisplayName(source, state);
  const notifications =
    newItems.length > MAX_SINGLE_NOTIFICATIONS
      ? [summaryNotification(source, state, newItems, context)]
      : newItems.map((item) => itemNotification(source, item, context));

  await Promise.all(
    notifications.map(async ({ id, url, options }) => {
      await browser.notifications.create(id, options);
      await rememberNotification(id, url);
    }),
  );
}

interface PendingNotification {
  id: string;
  url?: string;
  options: Browser.notifications.NotificationCreateOptions;
}

function itemNotification(source: Source, item: FeedItem, context: string): PendingNotification {
  const isMail = source.kind === 'gmail';
  return {
    id: `${source.id}:${item.id}`,
    url: item.url,
    options: {
      ...baseOptions(source, item.urgent),
      title: isMail ? item.author : item.title,
      message: isMail ? item.title : `${item.author} · ${item.snippet}`,
      contextMessage: context,
    },
  };
}

function summaryNotification(source: Source, state: SourceState, items: FeedItem[], context: string): PendingNotification {
  const noun = source.kind === 'gmail' ? 'emails' : 'incidents';
  return {
    id: `${source.id}:summary:${Date.now()}`,
    url: state.homeUrl,
    options: {
      ...baseOptions(source, items.some((item) => item.urgent)),
      title: `${items.length} new ${noun}`,
      message: items.slice(0, MAX_SINGLE_NOTIFICATIONS).map((item) => item.title).join('\n'),
      contextMessage: context,
    },
  };
}

function baseOptions(source: Source, urgent: boolean) {
  return {
    type: 'basic' as const,
    iconUrl: browser.runtime.getURL('/icons/icon-128.png'),
    priority: urgent ? 2 : 0,
    requireInteraction: source.alerts.keepOnScreen,
    silent: true,
  };
}

async function rememberNotification(id: string, url: string | undefined): Promise<void> {
  if (!isSafeUrl(url)) return;
  const urls = await notificationUrlsItem.getValue();
  await notificationUrlsItem.setValue({ ...urls, [id]: url });
}

async function openNotification(id: string): Promise<void> {
  const url = (await notificationUrlsItem.getValue())[id];
  await openTabNextToCurrent(url);
  await browser.notifications.clear(id);
  await forgetNotification(id);
}

async function forgetNotification(id: string): Promise<void> {
  const { [id]: _removed, ...rest } = await notificationUrlsItem.getValue();
  await notificationUrlsItem.setValue(rest);
}
