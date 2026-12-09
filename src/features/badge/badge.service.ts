import { browser } from 'wxt/browser';
import type { SourceState } from '../sources/sources.types';

const COLORS = {
  normal: '#2563eb',
  urgent: '#dc2626',
  failing: '#6b7280',
};

export interface Badge {
  text: string;
  color: string;
  title: string;
}

export function badgeFor(states: SourceState[]): Badge {
  const total = states.reduce((sum, state) => sum + (state.error ? 0 : state.count), 0);
  const allFailing = states.length > 0 && states.every((state) => state.error);
  const urgent = states.some((state) => state.items.some((item) => item.urgent));

  if (allFailing) return { text: '!', color: COLORS.failing, title: 'Bunny Notifier: check failed, open for details' };
  return {
    text: total <= 0 ? '' : total > 99 ? '99+' : String(total),
    color: urgent ? COLORS.urgent : COLORS.normal,
    title: `Bunny Notifier: ${total} unread`,
  };
}

export async function updateBadge(states: SourceState[]): Promise<void> {
  const { text, color, title } = badgeFor(states);
  await Promise.all([
    browser.action.setBadgeText({ text }),
    browser.action.setBadgeBackgroundColor({ color }),
    browser.action.setBadgeTextColor({ color: '#ffffff' }),
    browser.action.setTitle({ title }),
  ]);
}
