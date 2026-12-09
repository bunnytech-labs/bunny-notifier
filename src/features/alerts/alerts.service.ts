import { browser, type Browser } from 'wxt/browser';
import { storage } from '#imports';
import { sourceDisplayName } from '../sources/sources.factory';
import { silenceIncidents } from '../ringing/ringing.service';
import { settingsItem } from '../sources/sources.storage';
import { ringsUntilHandled, type FeedItem, type Source, type SourceState } from '../sources/sources.types';
import { openTabNextToCurrent } from '../../utils/open-tab';
import { isAllowedUrl } from '../../utils/safe-url';
import { playSoundOffscreen } from './offscreen-audio';

const MAX_SINGLE_NOTIFICATIONS = 3;

/** What a notification announced: the page its click opens and the items it named. */
interface ShownNotification {
  url?: string;
  itemIds: string[];
}

/** Notification id → what it announced; session storage survives worker restarts. */
const shownNotificationsItem = storage.defineItem<Record<string, ShownNotification>>('session:shownNotifications', {
  fallback: {},
});
let pendingUpdate = Promise.resolve();

export async function alertNewItems(source: Source, state: SourceState, newItems: FeedItem[]): Promise<void> {
  if (newItems.length === 0) return;
  await Promise.all([
    source.alerts.desktop ? showNotifications(source, state, newItems) : undefined,
    // A triggered incident already rings on repeat; one more chime on top would clash.
    ringsForItems(source, newItems) ? undefined : playSoundOffscreen(source.alerts),
  ]);
}

export function registerNotificationHandlers(): void {
  browser.notifications.onClicked.addListener((notificationId) => void openNotification(notificationId));
  browser.notifications.onButtonClicked.addListener((notificationId) => void silenceFromNotification(notificationId));
  browser.notifications.onClosed.addListener((notificationId) => void forgetNotification(notificationId));
}

function ringsForItems(source: Source, items: FeedItem[]): boolean {
  return source.kind === 'pagerduty' && ringsUntilHandled(source) && items.some((item) => item.urgent);
}

async function showNotifications(source: Source, state: SourceState, newItems: FeedItem[]): Promise<void> {
  const context = sourceDisplayName(source, state);
  const notifications =
    newItems.length > MAX_SINGLE_NOTIFICATIONS
      ? [summaryNotification(source, state, newItems, context)]
      : newItems.map((item) => itemNotification(source, item, context));

  await updateShownNotifications((shown) => ({
    ...shown,
    ...Object.fromEntries(
      notifications.map(({ id, url, itemIds }) => [id, { url: isAllowedUrl(url) ? url : undefined, itemIds }]),
    ),
  }));
  await Promise.all(notifications.map(({ id, options }) => browser.notifications.create(id, options)));
}

interface PendingNotification {
  id: string;
  url?: string;
  itemIds: string[];
  options: Browser.notifications.NotificationCreateOptions;
}

function itemNotification(source: Source, item: FeedItem, context: string): PendingNotification {
  const isMail = source.kind === 'gmail';
  return {
    id: `${source.id}:${item.id}`,
    url: item.url,
    itemIds: [item.id],
    options: {
      ...baseOptions(source, item.urgent),
      ...(ringsForItems(source, [item]) ? { buttons: [{ title: 'Silence' }] } : {}),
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
    itemIds: items.map((item) => item.id),
    options: {
      ...baseOptions(source, items.some((item) => item.urgent)),
      ...(ringsForItems(source, items) ? { buttons: [{ title: 'Silence' }] } : {}),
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

/** Notifications of several sources are shown at once, so their records are written one after another. */
function updateShownNotifications(change: (shown: Record<string, ShownNotification>) => Record<string, ShownNotification>) {
  pendingUpdate = pendingUpdate
    .then(async () => shownNotificationsItem.setValue(change(await shownNotificationsItem.getValue())))
    .catch((error) => console.error('Could not remember a notification', error));
  return pendingUpdate;
}

async function openNotification(id: string): Promise<void> {
  const url = (await shownNotificationsItem.getValue())[id]?.url;
  await silenceFromNotification(id);
  await openTabNextToCurrent(url);
  await browser.notifications.clear(id);
  await forgetNotification(id);
}

async function forgetNotification(id: string): Promise<void> {
  await updateShownNotifications(({ [id]: _removed, ...rest }) => rest);
}

/**
 * Silences exactly the incidents the notification announced, never ones that triggered after it was
 * shown. Notification ids are `<source id>:<item id>` or `<source id>:summary:<time>`; only incidents ring.
 */
async function silenceFromNotification(notificationId: string): Promise<void> {
  const sourceId = notificationId.slice(0, notificationId.indexOf(':'));
  const { sources } = await settingsItem.getValue();
  if (sources.find((source) => source.id === sourceId)?.kind !== 'pagerduty') return;

  const itemIds = (await shownNotificationsItem.getValue())[notificationId]?.itemIds ?? [];
  if (itemIds.length > 0) await silenceIncidents([{ sourceId, itemIds }]);
}
