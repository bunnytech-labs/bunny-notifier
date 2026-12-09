import type { FeedItem, FetchResult, PagerDutyRegion, PagerDutySource } from '../sources/sources.types';

const API_ORIGINS: Record<PagerDutyRegion, string> = {
  us: 'https://api.pagerduty.com',
  eu: 'https://api.eu.pagerduty.com',
};
const DEFAULT_HOME_URL = 'https://app.pagerduty.com/incidents';

export interface PagerDutyIncident {
  id: string;
  incident_number: number;
  title: string;
  status: 'triggered' | 'acknowledged' | 'resolved';
  urgency: 'high' | 'low';
  html_url: string;
  created_at: string;
  service?: { summary?: string | null };
}

interface IncidentsResponse {
  incidents: PagerDutyIncident[];
  total: number | null;
}

interface PagerDutyUser {
  id: string;
  email: string;
  name: string;
}

const currentUserByToken = new Map<string, PagerDutyUser>();

export function incidentsUrl(source: PagerDutySource, userId?: string): string {
  const params = new URLSearchParams({ limit: '100', total: 'true', date_range: 'all', sort_by: 'created_at:desc' });
  params.append('statuses[]', 'triggered');
  if (source.includeAcknowledged) params.append('statuses[]', 'acknowledged');
  if (source.onlyHighUrgency) params.append('urgencies[]', 'high');
  if (userId) params.append('user_ids[]', userId);
  return `${API_ORIGINS[source.region]}/incidents?${params}`;
}

export function incidentToFeedItem(incident: PagerDutyIncident): FeedItem {
  return {
    id: incident.id,
    title: incident.title,
    author: incident.service?.summary || 'PagerDuty',
    snippet: `#${incident.incident_number} · ${incident.urgency} urgency`,
    url: incident.html_url,
    timestamp: incident.created_at,
    urgent: incident.status === 'triggered',
    status: incident.status,
  };
}

export function incidentsHomeUrl(incidents: PagerDutyIncident[]): string {
  const sample = incidents[0]?.html_url;
  return sample ? `${new URL(sample).origin}/incidents` : DEFAULT_HOME_URL;
}

export async function fetchPagerDuty(source: PagerDutySource): Promise<FetchResult> {
  if (!source.apiToken.trim()) throw new Error('Add a PagerDuty API token in settings');

  const user = source.onlyMine ? await fetchCurrentUser(source) : undefined;
  const response = await pagerDutyGet<IncidentsResponse>(source, incidentsUrl(source, user?.id));
  return {
    items: response.incidents.map(incidentToFeedItem).sort((a, b) => Number(b.urgent) - Number(a.urgent)),
    count: response.total ?? response.incidents.length,
    homeUrl: incidentsHomeUrl(response.incidents),
    accountLabel: user?.email,
  };
}

async function fetchCurrentUser(source: PagerDutySource): Promise<PagerDutyUser> {
  const cached = currentUserByToken.get(source.apiToken);
  if (cached) return cached;

  try {
    const { user } = await pagerDutyGet<{ user: PagerDutyUser }>(source, `${API_ORIGINS[source.region]}/users/me`);
    currentUserByToken.set(source.apiToken, user);
    return user;
  } catch {
    throw new Error('"Only my incidents" needs a personal (user) API token, not an account token');
  }
}

async function pagerDutyGet<T>(source: PagerDutySource, url: string): Promise<T> {
  const response = await fetch(url, {
    cache: 'no-store',
    headers: {
      Authorization: `Token token=${source.apiToken.trim()}`,
      Accept: 'application/vnd.pagerduty+json;version=2',
    },
  });
  if (response.status === 401) throw new Error('PagerDuty rejected the API token');
  if (!response.ok) throw new Error(`PagerDuty: ${await readErrorMessage(response)}`);
  return response.json() as Promise<T>;
}

async function readErrorMessage(response: Response): Promise<string> {
  const body = await response.json().catch(() => undefined);
  return body?.error?.message ?? `HTTP ${response.status}`;
}
