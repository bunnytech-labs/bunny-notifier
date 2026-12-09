import { fakeBrowser } from 'wxt/testing/fake-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handledItemsItem } from '../actions/handled.storage';
import { createGmailSource, createPagerDutySource } from '../sources/sources.factory';
import type { FeedItem, FetchResult, PagerDutySource } from '../sources/sources.types';
import { withoutResolvedPagerDutyAlerts } from './resolved-alerts.service';

const { fetchIncidentStatus, runGmailAction, fetchMessageText } = vi.hoisted(() => ({
  fetchIncidentStatus: vi.fn(),
  runGmailAction: vi.fn(),
  fetchMessageText: vi.fn(),
}));
vi.mock('../pagerduty/pagerduty.api', () => ({ fetchIncidentStatus }));
vi.mock('../gmail/gmail.actions', () => ({ runGmailAction }));
vi.mock('../gmail/gmail.message', () => ({ fetchMessageText }));

const gmail = createGmailSource(0);
let pagerDuty: PagerDutySource;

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
/** "[PagerDuty … ALERT] You have N TRIGGERED Incidents", from the EU region, naming the given incidents. */
const reminder = (id: string, numbers: number[], announced = numbers.length) =>
  mail(id, {
    title: `[PagerDuty Low-Urgency ALERT] You have ${announced} TRIGGERED Incident${announced === 1 ? '' : 's'} (a42c8)`,
    author: 'PagerDuty',
    authorEmail: 'no-reply@eu.pagerduty.com',
    snippet: numbers.map((number) => `Incident #${number} Claude asks`).join(' '),
  });
const feed = (...items: FeedItem[]): FetchResult => ({ items, count: items.length, homeUrl: 'https://mail.google.com/mail/u/0/' });
const statuses = (byNumber: Record<number, string>) =>
  fetchIncidentStatus.mockImplementation(async (_source, number: number) => byNumber[number]);

describe('withoutResolvedPagerDutyAlerts', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    fetchIncidentStatus.mockReset();
    runGmailAction.mockReset().mockResolvedValue(undefined);
    fetchMessageText.mockReset().mockResolvedValue(undefined);
    // A fresh token per test, so answers kept for a token don't carry over.
    pagerDuty = { ...createPagerDutySource(), apiToken: `token-${Math.random()}`, region: 'eu' };
  });

  it('drops a reminder whose incidents are all resolved, remembers it and marks it read', async () => {
    statuses({ 2160: 'resolved', 2161: 'resolved' });

    const result = await withoutResolvedPagerDutyAlerts(gmail, feed(reminder('r1', [2160, 2161]), mail('m1')), [pagerDuty]);

    expect(result).toEqual(feed(mail('m1')));
    expect(fetchIncidentStatus).toHaveBeenCalledWith(pagerDuty, 2160);
    expect(Object.keys((await handledItemsItem.getValue())[gmail.id] ?? {})).toEqual(['r1']);
    expect(runGmailAction).toHaveBeenCalledWith(0, 'markRead', ['r1-hex']);
  });

  it('keeps it when any incident is still open, unknown, or the check fails', async () => {
    const original = feed(reminder('r1', [2160, 2161]));

    statuses({ 2160: 'resolved', 2161: 'acknowledged' });
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty])).toEqual(original);

    statuses({ 2160: 'resolved' });
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty])).toEqual(original);

    fetchIncidentStatus.mockRejectedValue(new Error('offline'));
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty])).toEqual(original);
    expect(runGmailAction).not.toHaveBeenCalled();
  });

  it("reads the whole email when the preview doesn't name every incident, once per email", async () => {
    statuses({ 2160: 'resolved', 2161: 'resolved', 2162: 'resolved' });
    fetchMessageText.mockResolvedValue('You have 3 TRIGGERED incidents Incident #2160 … Incident #2161 … Incident #2162 …');
    const partial = reminder('r9', [2160], 3);

    expect((await withoutResolvedPagerDutyAlerts(gmail, feed(partial), [pagerDuty])).items).toEqual([]);
    expect(fetchMessageText).toHaveBeenCalledWith(0, 'r9-hex');

    await withoutResolvedPagerDutyAlerts(gmail, feed(partial), [pagerDuty]);
    expect(fetchMessageText).toHaveBeenCalledTimes(1);
  });

  it("keeps a partial preview when the whole email can't settle it", async () => {
    statuses({ 2160: 'resolved', 2161: 'resolved' });
    const partial = (id: string) => feed(reminder(id, [2160], 3));

    fetchMessageText.mockResolvedValueOnce('Incident #2160 … Incident #2161'); // two of three
    expect(await withoutResolvedPagerDutyAlerts(gmail, partial('p1'), [pagerDuty])).toEqual(partial('p1'));

    fetchMessageText.mockResolvedValueOnce(undefined); // signed out, or a longer thread
    expect(await withoutResolvedPagerDutyAlerts(gmail, partial('p2'), [pagerDuty])).toEqual(partial('p2'));

    fetchMessageText.mockRejectedValueOnce(new Error('offline'));
    expect(await withoutResolvedPagerDutyAlerts(gmail, partial('p3'), [pagerDuty])).toEqual(partial('p3'));
    expect(fetchIncidentStatus).not.toHaveBeenCalled();
  });

  it('keeps it unless exactly one account in the sender region could have sent it', async () => {
    statuses({ 2160: 'resolved' });
    const original = feed(reminder('r1', [2160]));
    const otherAccount = { ...pagerDuty, id: 'other', apiToken: 'other-token' };
    const sameAccountTwice = { ...pagerDuty, id: 'mine-only', onlyMine: true };

    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [])).toEqual(original);
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [{ ...pagerDuty, region: 'us' }])).toEqual(original);
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty, otherAccount])).toEqual(original);
    expect(fetchIncidentStatus).not.toHaveBeenCalled();
    expect(fetchMessageText).not.toHaveBeenCalled();

    expect((await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty, sameAccountTwice])).items).toEqual([]);
  });

  it('still drops it when marking it read fails', async () => {
    statuses({ 2160: 'resolved' });
    runGmailAction.mockRejectedValue(new Error('signed out'));

    expect((await withoutResolvedPagerDutyAlerts(gmail, feed(reminder('r1', [2160])), [pagerDuty])).items).toEqual([]);
  });
});
