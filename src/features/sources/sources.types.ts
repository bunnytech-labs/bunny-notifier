export type BuiltInSound = 'chime' | 'ding' | 'pop' | 'alarm';
export type SoundId = 'none' | BuiltInSound | 'custom';

export interface SoundSettings {
  sound: SoundId;
  /** Data URL of a user-uploaded audio file, used when sound is 'custom'. */
  customSound?: string;
  /** 0 to 1. */
  volume: number;
}

export interface AlertSettings extends SoundSettings {
  desktop: boolean;
  keepOnScreen: boolean;
}

interface SourceBase {
  id: string;
  /** Optional label; the detected account name is shown when empty. */
  name: string;
  enabled: boolean;
  alerts: AlertSettings;
}

export interface GmailSource extends SourceBase {
  kind: 'gmail';
  /** The N in mail.google.com/mail/u/N: the order of the signed-in accounts. */
  accountIndex: number;
  /** Empty for the inbox, or a feed label such as ^iim or ^sq_ig_i_personal. */
  label: string;
  /** The button on each email in the popup; archive when unset. */
  quickAction?: GmailQuickAction;
}

export type GmailQuickAction = 'archive' | 'markRead';

export function quickActionOf(source: GmailSource): GmailQuickAction {
  return source.quickAction ?? 'archive';
}

export type PagerDutyRegion = 'us' | 'eu';

export interface PagerDutySource extends SourceBase {
  kind: 'pagerduty';
  apiToken: string;
  region: PagerDutyRegion;
  onlyMine: boolean;
  onlyHighUrgency: boolean;
  includeAcknowledged: boolean;
  /** Repeat the sound while an incident is triggered; on when unset. */
  ringUntilHandled?: boolean;
  /** Sent as PagerDuty's From header to resolve incidents with an account API key. */
  fromEmail?: string;
}

export function ringsUntilHandled(source: PagerDutySource): boolean {
  return source.ringUntilHandled ?? true;
}

export type Source = GmailSource | PagerDutySource;
export type SourceKind = Source['kind'];

export interface FeedItem {
  id: string;
  title: string;
  /** Sender for mail, service for incidents. */
  author: string;
  /** The sender's address, for mail. */
  authorEmail?: string;
  snippet: string;
  url: string;
  /** ISO date. */
  timestamp: string;
  urgent: boolean;
  status?: string;
  /** Gmail's hex thread id, used to archive the thread. */
  threadId?: string;
}

export interface FetchResult {
  items: FeedItem[];
  /** Total unread or open count; may exceed items.length. */
  count: number;
  homeUrl: string;
  accountLabel?: string;
}

/** What was already seen, so only genuinely new items raise alerts. */
export interface Baseline {
  seenIds: string[];
  /** Newest item time seen so far, in epoch ms. */
  watermark: number;
}

export interface SourceState {
  items: FeedItem[];
  count: number;
  homeUrl?: string;
  accountLabel?: string;
  error?: string;
  lastChecked?: number;
  baseline?: Baseline;
}

export interface Settings {
  pollMinutes: number;
  sources: Source[];
}
