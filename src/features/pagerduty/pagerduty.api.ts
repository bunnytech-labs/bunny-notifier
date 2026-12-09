import { requestTimeout } from '@/utils/request';
import { clip, MAX_TEXT } from '@/utils/clip';
import { isAllowedUrl } from '@/utils/safe-url';
import type { FeedItem, FetchResult, PagerDutyRegion, PagerDutySource } from '../sources/sources.types';

const API_ORIGINS: Record<PagerDutyRegion, string> = {
  us: 'https://api.pagerduty.com',
  eu: 'https://api.eu.pagerduty.com',
};
const DEFAULT_HOME_URL = 'https://app.pagerduty.com/incidents';
export const READ_ONLY_TOKEN = "PagerDuty refused: this token can't resolve this incident (read-only, or no access to it)";
const NEEDS_FROM_EMAIL = 'Add your PagerDuty email in settings to resolve incidents with an account API key';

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
  more?: boolean;
}

const PAGE_SIZE = 100;
/** Triggered incidents are read page by page, so newer acknowledged ones can never crowd one out. */
const MAX_TRIGGERED_PAGES = 10;

interface PagerDutyUser {
  id: string;
  email: string;
  name: string;
}

const currentUserByToken = new Map<string, PagerDutyUser>();

export function incidentsUrl(source: PagerDutySource, status: IncidentStatus, userId?: string, offset = 0): string {
  const params = new URLSearchParams({
    limit: String(PAGE_SIZE),
    offset: String(offset),
    total: 'true',
    date_range: 'all',
    sort_by: 'created_at:desc',
  });
  params.append('statuses[]', status);
  if (source.onlyHighUrgency) params.append('urgencies[]', 'high');
  if (userId) params.append('user_ids[]', userId);
  return `${API_ORIGINS[source.region]}/incidents?${params}`;
}

export function incidentToFeedItem(incident: PagerDutyIncident): FeedItem {
  return {
    id: incident.id,
    title: clip(incident.title, MAX_TEXT.title),
    author: clip(incident.service?.summary || 'PagerDuty', MAX_TEXT.name),
    snippet: `#${incident.incident_number} · ${incident.urgency} urgency`,
    url: incident.html_url,
    timestamp: incident.created_at,
    urgent: incident.status === 'triggered',
    status: incident.status,
  };
}

/** The account's incident list, from where its incidents live; PagerDuty's own default otherwise. */
export function incidentsHomeUrl(incidents: PagerDutyIncident[]): string {
  const sample = incidents[0]?.html_url;
  return sample && isAllowedUrl(sample) ? `${new URL(sample).origin}/incidents` : DEFAULT_HOME_URL;
}

export async function fetchPagerDuty(source: PagerDutySource): Promise<FetchResult> {
  if (!source.apiToken.trim()) throw new Error('Add a PagerDuty API token in settings');

  const user = source.onlyMine ? await fetchCurrentUser(source) : undefined;
  const [triggered, acknowledged] = await Promise.all([
    triggeredIncidents(source, user?.id),
    source.includeAcknowledged
      ? pagerDutyGet<IncidentsResponse>(source, incidentsUrl(source, 'acknowledged', user?.id))
      : { incidents: [], total: 0 },
  ]);
  const incidents = uniqueById([...triggered.incidents, ...acknowledged.incidents]);
  return {
    items: incidents.map(incidentToFeedItem),
    count: (triggered.total ?? triggered.incidents.length) + (acknowledged.total ?? acknowledged.incidents.length),
    homeUrl: incidentsHomeUrl(incidents),
    accountLabel: user?.email,
  };
}

/** Every triggered incident, up to ten pages, asked on its own and listed first. */
async function triggeredIncidents(source: PagerDutySource, userId?: string): Promise<IncidentsResponse> {
  const incidents: PagerDutyIncident[] = [];
  let total: number | null = null;
  for (let page = 0; page < MAX_TRIGGERED_PAGES; page++) {
    const response = await pagerDutyGet<IncidentsResponse>(source, incidentsUrl(source, 'triggered', userId, page * PAGE_SIZE));
    incidents.push(...response.incidents);
    total = response.total;
    if (!response.more || response.incidents.length === 0) break;
  }
  return { incidents, total };
}

/** The first copy of each incident: one that changed status between the two requests counts as triggered. */
function uniqueById(incidents: PagerDutyIncident[]): PagerDutyIncident[] {
  const byId = new Map<string, PagerDutyIncident>();
  for (const incident of incidents) if (!byId.has(incident.id)) byId.set(incident.id, incident);
  return [...byId.values()];
}

export type IncidentStatus = PagerDutyIncident['status'];

export interface IncidentSummary {
  status: IncidentStatus;
  title: string;
  /** The PagerDuty account the incident belongs to, e.g. acme.pagerduty.com. */
  accountHost?: string;
}

/** An incident's status and title by its number, or undefined when this account has no such incident. */
export async function fetchIncident(source: PagerDutySource, incidentNumber: number): Promise<IncidentSummary | undefined> {
  const response = await fetch(`${API_ORIGINS[source.region]}/incidents/${incidentNumber}`, tokenRequest(source));
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`PagerDuty: ${await readErrorMessage(response)}`);
  const { incident } = (await response.json()) as { incident: PagerDutyIncident };
  return { status: incident.status, title: incident.title, accountHost: accountHostOf(incident.html_url) };
}

/** Marks the incident resolved in PagerDuty. */
export async function resolveIncident(source: PagerDutySource, incidentId: string): Promise<void> {
  const from = (await currentUser(source))?.email ?? source.fromEmail?.trim();
  if (!from) throw new Error(NEEDS_FROM_EMAIL);

  const request = tokenRequest(source);
  const response = await fetch(`${API_ORIGINS[source.region]}/incidents/${encodeURIComponent(incidentId)}`, {
    ...request,
    method: 'PUT',
    headers: { ...request.headers, 'Content-Type': 'application/json', From: from },
    body: JSON.stringify({ incident: { type: 'incident_reference', status: 'resolved' } }),
  });
  if (response.status === 401) throw new Error('PagerDuty rejected the API token');
  if (response.status === 403) throw new Error(READ_ONLY_TOKEN);
  if (!response.ok) throw new Error(`PagerDuty: ${await readErrorMessage(response)}`);
}

async function fetchCurrentUser(source: PagerDutySource): Promise<PagerDutyUser> {
  const user = await currentUser(source);
  if (!user) throw new Error('"Only my incidents" needs a personal (user) API token, not an account token');
  return user;
}

/** The token's owner; only user tokens have one, account keys answer with an error. */
async function currentUser(source: PagerDutySource): Promise<PagerDutyUser | undefined> {
  const key = `${source.region}:${source.apiToken.trim()}`;
  const cached = currentUserByToken.get(key);
  if (cached) return cached;

  try {
    const { user } = await pagerDutyGet<{ user: PagerDutyUser }>(source, `${API_ORIGINS[source.region]}/users/me`);
    currentUserByToken.set(key, user);
    return user;
  } catch (error) {
    // An account key has no user, and PagerDuty refuses it with a client error; anything else is a failed check.
    if (error instanceof PagerDutyError && NO_USER_STATUSES.has(error.status)) return undefined;
    throw error;
  }
}

const NO_USER_STATUSES = new Set([400, 403, 404]);

class PagerDutyError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function accountHostOf(url: string): string | undefined {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return undefined;
  }
}

/** The token goes only to PagerDuty's API: a redirect anywhere else fails instead of being followed. */
function tokenRequest(source: PagerDutySource): RequestInit & { headers: Record<string, string> } {
  return {
    cache: 'no-store',
    redirect: 'error',
    signal: requestTimeout(),
    headers: {
      Authorization: `Token token=${source.apiToken.trim()}`,
      Accept: 'application/vnd.pagerduty+json;version=2',
    },
  };
}

async function pagerDutyGet<T>(source: PagerDutySource, url: string): Promise<T> {
  const response = await fetch(url, tokenRequest(source));
  if (response.status === 401) throw new PagerDutyError('PagerDuty rejected the API token', 401);
  if (!response.ok) throw new PagerDutyError(`PagerDuty: ${await readErrorMessage(response)}`, response.status);
  return response.json() as Promise<T>;
}

async function readErrorMessage(response: Response): Promise<string> {
  const body = await response.json().catch(() => undefined);
  return body?.error?.message ?? `HTTP ${response.status}`;
}
