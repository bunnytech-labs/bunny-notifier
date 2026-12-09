import { browser } from 'wxt/browser';
import { isSafeUrl } from '@/utils/safe-url';

export async function openPage(url: string | undefined): Promise<void> {
  if (!isSafeUrl(url)) return;
  await browser.tabs.create({ url });
  window.close();
}

export async function openSettings(): Promise<void> {
  await browser.runtime.openOptionsPage();
  window.close();
}
