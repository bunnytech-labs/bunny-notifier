import { fakeBrowser } from 'wxt/testing/fake-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handledItemsItem } from '../actions/handled.storage';
import { createGmailSource, createPagerDutySource } from '../sources/sources.factory';
import type { FeedItem, FetchResult } from '../sources/sources.types';
import { withoutResolvedPagerDutyAlerts } from './resolved-alerts.service';

const { fetchIncidentStatus, runGmailAction } = vi.hoisted(() => ({ fetchIncidentStatus: vi.fn(), runGmailAction: vi.fn() }));
vi.mock('../pagerduty/pagerduty.api', () => ({ fetchIncidentStatus }));
vi.mock('../gmail/gmail.actions', () => ({ runGmailAction }));

const gmail = createGmailSource(0);
let pagerDuty = { ...createPagerDutySource(), apiToken: 'token', region: 'eu' as const };

const mail = (id: string, overrides: Partial<FeedItem> = {}): FeedItem => ({
  id,
  threadId: `${id}-hex`,
  title: 'Lunch?',
  author: 'Jane',
  authorEmail: 'jane@example.com',
  snippet: '',
  url: 'https://mail.google.com/mail/u/0/#inbox/x',
  timestamp: '2026-12-09T20:35:00Z',
  urgent: false,
  ...overrides,
});
const reminder = (id: string, snippet: string) =>
  mail(id, {
    title: '[PagerDuty Low-Urgency ALERT] You have 2 TRIGGERED Incidents (a42c8)',
    author: 'PagerDuty',
    authorEmail: 'no-reply@eu.pagerduty.com',
    snippet,
  });
const feed = (...items: FeedItem[]): FetchResult => ({ items, count: items.length, homeUrl: 'https://mail.google.com/mail/u/0/' });
const statuses = (byNumber: Record<number, string>) =>
  fetchIncidentStatus.mockImplementation(async (_source, number: number) => byNumber[number]);

describe('withoutResolvedPagerDutyAlerts', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    fetchIncidentStatus.mockReset();
    runGmailAction.mockReset().mockResolvedValue(undefined);
    pagerDuty = { ...pagerDuty, apiToken: `token-${Math.random()}` }; // no answers carried over between tests
  });

  it('drops a reminder whose incidents are all resolved, remembers it and marks it read', async () => {
    statuses({ 2160: 'resolved', 2161: 'resolved' });

    const result = await withoutResolvedPagerDutyAlerts(gmail, feed(reminder('r1', 'Incident #2160 … Incident #2161'), mail('m1')), [pagerDuty]);

    expect(result).toEqual(feed(mail('m1')));
    expect(fetchIncidentStatus).toHaveBeenCalledWith(pagerDuty, 2160);
    expect(Object.keys((await handledItemsItem.getValue())[gmail.id] ?? {})).toEqual(['r1']);
    expect(runGmailAction).toHaveBeenCalledWith(0, 'markRead', ['r1-hex']);
  });

  it('keeps it when any incident is still open, unknown, or the check fails', async () => {
    const original = feed(reminder('r1', 'Incident #2160 … Incident #2161'));

    statuses({ 2160: 'resolved', 2161: 'acknowledged' });
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty])).toEqual(original);

    statuses({ 2160: 'resolved' });
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty])).toEqual(original);

    fetchIncidentStatus.mockRejectedValue(new Error('offline'));
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty])).toEqual(original);
    expect(runGmailAction).not.toHaveBeenCalled();
  });

  it('keeps it without a PagerDuty account or incident numbers to check', async () => {
    const original = feed(reminder('r1', 'Incident #2160'), reminder('r2', 'You have 2 triggered incidents'));
    statuses({ 2160: 'resolved' });

    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [])).toEqual(original);
    expect(fetchIncidentStatus).not.toHaveBeenCalled();
    expect((await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty])).items.map((item) => item.id)).toEqual(['r2']);
  });

  it('still drops it when marking it read fails', async () => {
    statuses({ 2160: 'resolved' });
    runGmailAction.mockRejectedValue(new Error('signed out'));

    expect((await withoutResolvedPagerDutyAlerts(gmail, feed(reminder('r1', 'Incident #2160')), [pagerDuty])).items).toEqual([]);
  });
});
