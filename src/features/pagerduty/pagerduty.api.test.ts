import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPagerDutySource } from '../sources/sources.factory';
import type { PagerDutySource } from '../sources/sources.types';
import { incident } from '@/test/fixtures';
import { fetchIncident, fetchPagerDuty, type PagerDutyIncident, incidentToFeedItem, incidentsHomeUrl, incidentsUrl, resolveIncident } from './pagerduty.api';


function source(overrides: Partial<PagerDutySource> = {}): PagerDutySource {
  return { ...createPagerDutySource(), apiToken: 'secret-token', ...overrides };
}

const queryOf = (url: string) => new URL(url).searchParams;

describe('incidentsUrl', () => {
  it('asks for one status of incident across all dates, one page at a time', () => {
    const query = queryOf(incidentsUrl(source(), 'triggered', undefined, 200));
    expect(query.getAll('statuses[]')).toEqual(['triggered']);
    expect(query.get('date_range')).toBe('all');
    expect(query.get('offset')).toBe('200');
    expect(query.getAll('urgencies[]')).toEqual([]);
  });

  it('applies the filters and region', () => {
    const url = incidentsUrl(source({ region: 'eu', onlyHighUrgency: true }), 'acknowledged', 'PUSER1');
    expect(url.startsWith('https://api.eu.pagerduty.com/incidents?')).toBe(true);
    expect(queryOf(url).getAll('statuses[]')).toEqual(['acknowledged']);
    expect(queryOf(url).getAll('urgencies[]')).toEqual(['high']);
    expect(queryOf(url).getAll('user_ids[]')).toEqual(['PUSER1']);
  });
});

/** A fake incident list that applies PagerDuty's statuses[], limit and offset, newest first as given. */
function serveIncidents(all: PagerDutyIncident[], me?: { id: string; email: string; name: string }) {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url.endsWith('/users/me')) return Response.json({ user: me });
    const query = queryOf(url);
    const matching = all.filter((incident) => query.getAll('statuses[]').includes(incident.status));
    const offset = Number(query.get('offset') ?? 0);
    const limit = Number(query.get('limit'));
    return Response.json({ incidents: matching.slice(offset, offset + limit), total: matching.length, more: offset + limit < matching.length });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('incidentToFeedItem', () => {
  it('marks triggered incidents as urgent', () => {
    expect(incidentToFeedItem(incident())).toEqual({
      id: 'PINC1',
      title: 'Database CPU at 95%',
      author: 'Billing API',
      snippet: '#1234 · high urgency',
      url: 'https://acme.pagerduty.com/incidents/PINC1',
      timestamp: '2026-12-09T09:30:00Z',
      urgent: true,
      status: 'triggered',
    });
    expect(incidentToFeedItem(incident({ status: 'acknowledged' })).urgent).toBe(false);
  });
});

describe('fetchPagerDuty', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('authenticates with the token and returns the open incidents', async () => {
    const fetchMock = serveIncidents([incident(), incident({ id: 'A1', status: 'acknowledged' })]);

    const result = await fetchPagerDuty(source());

    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.headers).toEqual({
      Authorization: 'Token token=secret-token',
      Accept: 'application/vnd.pagerduty+json;version=2',
    });
    expect(init?.redirect).toBe('error');
    expect(result.count).toBe(2);
    expect(result.homeUrl).toBe('https://acme.pagerduty.com/incidents');
    expect(result.items[0]?.title).toBe('Database CPU at 95%');
  });

  it('filters to the token owner for "only mine"', async () => {
    const fetchMock = serveIncidents([], { id: 'PUSER1', email: 'oncall@example.com', name: 'On Call' });

    const result = await fetchPagerDuty(source({ apiToken: 'user-token', onlyMine: true }));

    expect(queryOf(fetchMock.mock.calls[1]![0]).getAll('user_ids[]')).toEqual(['PUSER1']);
    expect(result.accountLabel).toBe('oncall@example.com');
    expect(result.homeUrl).toBe('https://app.pagerduty.com/incidents');
  });

  it('fails the check, rather than blaming the token, when PagerDuty cannot say who owns it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: { message: 'Service Unavailable' } }, { status: 503 })));
    await expect(fetchPagerDuty(source({ apiToken: 'flaky-token', onlyMine: true }))).rejects.toThrow('PagerDuty: Service Unavailable');

    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: { message: 'Account keys have no user' } }, { status: 400 })));
    await expect(fetchPagerDuty(source({ apiToken: 'account-key', onlyMine: true }))).rejects.toThrow('needs a personal (user) API token');
  });

  it('explains token problems', async () => {
    await expect(fetchPagerDuty(source({ apiToken: ' ' }))).rejects.toThrow('Add a PagerDuty API token');

    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })));
    await expect(fetchPagerDuty(source())).rejects.toThrow('PagerDuty rejected the API token');

    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: { message: 'Rate limited' } }, { status: 429 })));
    await expect(fetchPagerDuty(source())).rejects.toThrow('PagerDuty: Rate limited');
  });
});

describe('incident order', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists triggered incidents before acknowledged ones', async () => {
    serveIncidents([
      incident({ id: 'A1', status: 'acknowledged' }),
      incident({ id: 'T1', status: 'triggered' }),
      incident({ id: 'A2', status: 'acknowledged' }),
    ]);
    expect((await fetchPagerDuty(source())).items.map((item) => item.id)).toEqual(['T1', 'A1', 'A2']);
  });

  it('never lets newer acknowledged incidents crowd out an older triggered one', async () => {
    const acknowledged = Array.from({ length: 150 }, (_, index) => incident({ id: `A${index}`, status: 'acknowledged' }));
    const triggered = Array.from({ length: 150 }, (_, index) => incident({ id: `T${index}`, status: 'triggered' }));
    serveIncidents([...acknowledged, ...triggered]);

    const result = await fetchPagerDuty(source());

    expect(result.items.filter((item) => item.urgent)).toHaveLength(150);
    expect(result.count).toBe(300);
  });
});

describe('resolveIncident', () => {
  afterEach(() => vi.unstubAllGlobals());

  function servePagerDuty(me: Response | undefined, update: Response) {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) =>
      url.endsWith('/users/me') ? (me ?? new Response('', { status: 400 })) : update);
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('resolves as the token owner with a user token', async () => {
    const fetchMock = servePagerDuty(
      Response.json({ user: { id: 'PU1', email: 'owner@example.com', name: 'Owner' } }),
      Response.json({ incident: { id: 'PINC1' } }),
    );

    await resolveIncident(source({ apiToken: 'resolve-user-token' }), 'PINC1');

    const [url, init] = fetchMock.mock.calls.at(-1)!;
    expect(url).toBe('https://api.pagerduty.com/incidents/PINC1');
    expect(init?.method).toBe('PUT');
    expect(init?.headers).toMatchObject({ From: 'owner@example.com', 'Content-Type': 'application/json' });
    expect(JSON.parse(init?.body as string)).toEqual({ incident: { type: 'incident_reference', status: 'resolved' } });
  });

  it('uses the email from settings with an account key, in the account region', async () => {
    const fetchMock = servePagerDuty(undefined, Response.json({ incident: { id: 'PINC1' } }));

    await resolveIncident(source({ apiToken: 'resolve-account-key', region: 'eu', fromEmail: 'me@example.com' }), 'PINC1');

    const [url, init] = fetchMock.mock.calls.at(-1)!;
    expect(url).toBe('https://api.eu.pagerduty.com/incidents/PINC1');
    expect(init?.headers).toMatchObject({ From: 'me@example.com' });
  });

  it('explains a read-only token and a missing email', async () => {
    servePagerDuty(undefined, new Response('', { status: 403 }));
    await expect(resolveIncident(source({ apiToken: 'read-only-key', fromEmail: 'me@example.com' }), 'PINC1')).rejects.toThrow(
      "PagerDuty refused: this token can't resolve this incident (read-only, or no access to it)",
    );

    servePagerDuty(undefined, Response.json({}));
    await expect(resolveIncident(source({ apiToken: 'no-email-key' }), 'PINC1')).rejects.toThrow('Add your PagerDuty email in settings');
  });
});

describe('fetchIncident', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('looks the incident up by its number in the account region, with the token never following a redirect', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ incident: incident({ status: 'resolved' }) }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchIncident(source({ region: 'eu' }), 2160)).toEqual({
      status: 'resolved',
      title: 'Database CPU at 95%',
      accountHost: 'acme.pagerduty.com',
    });
    expect(fetchMock.mock.calls[0]![0]).toBe('https://api.eu.pagerduty.com/incidents/2160');
    expect(fetchMock.mock.calls[0]![1]?.redirect).toBe('error');
  });

  it('answers undefined for an incident this account does not have, and throws on errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })));
    expect(await fetchIncident(source(), 9999)).toBeUndefined();

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 500 })));
    await expect(fetchIncident(source(), 2160)).rejects.toThrow('PagerDuty');
  });
});

describe('incidentsHomeUrl', () => {
  it("opens the account's incident list, and PagerDuty's default for anything that is not a PagerDuty page", () => {
    expect(incidentsHomeUrl([incident()])).toBe('https://acme.pagerduty.com/incidents');
    expect(incidentsHomeUrl([incident({ html_url: 'https://evil.example/incidents/P1' })])).toBe('https://app.pagerduty.com/incidents');
    expect(incidentsHomeUrl([incident({ html_url: 'not a url' })])).toBe('https://app.pagerduty.com/incidents');
    expect(incidentsHomeUrl([])).toBe('https://app.pagerduty.com/incidents');
  });
});
