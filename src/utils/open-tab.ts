import { browser } from 'wxt/browser';
import { isAllowedUrl } from './safe-url';

/** Opens a Gmail or PagerDuty page in a new tab right after the active one, and brings its window forward. */
export async function openTabNextToCurrent(url: string | undefined): Promise<void> {
  if (!isAllowedUrl(url)) return;
  const [active] = await browser.tabs.query({ active: true, currentWindow: true });
  const tab = await browser.tabs.create({
    url,
    windowId: active?.windowId,
    index: active ? active.index + 1 : undefined,
    openerTabId: active?.id,
  });
  if (tab.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true });
}
