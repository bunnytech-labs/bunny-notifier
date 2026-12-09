import type { AlertSettings, GmailSource, PagerDutySource, Source, SourceState } from './sources.types';

const GMAIL_ALERTS: AlertSettings = { desktop: true, keepOnScreen: false, sound: 'chime', volume: 0.6 };
const PAGERDUTY_ALERTS: AlertSettings = { desktop: true, keepOnScreen: true, sound: 'alarm', volume: 0.8 };

export function createGmailSource(accountIndex = 0, name = ''): GmailSource {
  return {
    id: crypto.randomUUID(),
    kind: 'gmail',
    name,
    enabled: true,
    accountIndex,
    label: '',
    quickAction: 'archive',
    alerts: { ...GMAIL_ALERTS },
  };
}

export function createPagerDutySource(): PagerDutySource {
  return {
    id: crypto.randomUUID(),
    kind: 'pagerduty',
    name: '',
    enabled: true,
    apiToken: '',
    region: 'us',
    onlyMine: false,
    onlyHighUrgency: false,
    includeAcknowledged: true,
    ringUntilHandled: true,
    alerts: { ...PAGERDUTY_ALERTS },
  };
}

export function defaultSourceName(source: Source): string {
  return source.kind === 'gmail' ? `Gmail account ${source.accountIndex}` : 'PagerDuty';
}

export function sourceDisplayName(source: Source, state?: SourceState): string {
  return source.name.trim() || state?.accountLabel || defaultSourceName(source);
}
