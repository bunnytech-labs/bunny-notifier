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
  const failing = states.filter((state) => state.error).length;
  // A failing PagerDuty check keeps its last incidents, so a triggered one keeps the badge red.
  const urgent = states.some((state) => state.items.some((item) => item.urgent));

  if (failing > 0 && failing === states.length && !urgent) {
    return { text: '!', color: COLORS.failing, title: 'Bunny Notifier: check failed, open for details' };
  }
  return {
    text: total <= 0 ? '' : total > 99 ? '99+' : String(total),
    color: urgent ? COLORS.urgent : COLORS.normal,
    title: `Bunny Notifier: ${total} unread${failing > 0 ? `, ${failing} check${failing === 1 ? '' : 's'} failed` : ''}`,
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
