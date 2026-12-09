import { browser } from 'wxt/browser';
import { openTabNextToCurrent } from '@/utils/open-tab';

export async function openPage(url: string | undefined): Promise<void> {
  await openTabNextToCurrent(url);
  window.close();
}

export async function openSettings(): Promise<void> {
  await browser.runtime.openOptionsPage();
  window.close();
}
