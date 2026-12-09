import { fakeBrowser } from 'wxt/testing/fake-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handledItemsItem } from '../actions/handled.storage';
import { createGmailSource, createPagerDutySource } from '../sources/sources.factory';
import type { FeedItem, FetchResult, PagerDutySource } from '../sources/sources.types';
import { lookupBudget, withoutResolvedPagerDutyAlerts } from './resolved-alerts.service';

const { fetchIncident, runGmailAction, fetchMessageText } = vi.hoisted(() => ({
  fetchIncident: vi.fn(),
  runGmailAction: vi.fn(),
  fetchMessageText: vi.fn(),
}));
vi.mock('../pagerduty/pagerduty.api', () => ({ fetchIncident }));
vi.mock('../gmail/gmail.actions', () => ({ runGmailAction }));
vi.mock('../gmail/gmail.message', () => ({ fetchMessageText }));

let gmail = createGmailSource(0);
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
const titleOf = (number: number) => `Disk full on node ${number}`;
/** What PagerDuty's reminder lists: each incident's number and title. */
const listing = (numbers: number[]) => numbers.map((number) => `Incident #${number} ${titleOf(number)}`).join(' ');
/** "[PagerDuty … ALERT] You have N TRIGGERED Incidents", from the EU region, its preview naming the first incident. */
const reminder = (id: string, numbers: number[], announced = numbers.length) =>
  mail(id, {
    title: `[PagerDuty Low-Urgency ALERT] You have ${announced} TRIGGERED Incident${announced === 1 ? '' : 's'} (a42c8)`,
    author: 'PagerDuty',
    authorEmail: 'no-reply@eu.pagerduty.com',
    snippet: listing(numbers.slice(0, 1)),
  });
const feed = (...items: FeedItem[]): FetchResult => ({ items, count: items.length, homeUrl: 'https://mail.google.com/mail/u/0/' });
/** This account's incidents by number; their titles are the ones the reminders list. */
const statuses = (byNumber: Record<number, string>, title = titleOf) =>
  fetchIncident.mockImplementation(async (_source, number: number) =>
    byNumber[number] ? { status: byNumber[number], title: title(number) } : undefined,
  );

describe('withoutResolvedPagerDutyAlerts', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    fetchIncident.mockReset();
    runGmailAction.mockReset().mockResolvedValue(undefined);
    fetchMessageText.mockReset().mockImplementation(async (_index: number, threadId: string) => texts[threadId]);
    for (const key of Object.keys(texts)) delete texts[key];
    // A fresh source and token per test, so texts and answers kept for them don't carry over.
    gmail = createGmailSource(0);
    pagerDuty = { ...createPagerDutySource(), apiToken: `token-${Math.random()}`, region: 'eu' };
  });

  /** The whole text Gmail's print view gives for each thread. */
  const texts: Record<string, string | undefined> = {};
  const withText = (email: FeedItem, numbers: number[]) => {
    texts[email.threadId!] = listing(numbers);
    return email;
  };

  it('reads a conversation again when it gains a message under the same id, and keeps it if it is no longer one email', async () => {
    statuses({ 2160: 'resolved', 2161: 'triggered' });
    const first = withText(reminder('r1', [2160, 2161]), [2160, 2161]);
    expect((await withoutResolvedPagerDutyAlerts(gmail, feed(first), [pagerDuty])).items).toEqual([first]);

    statuses({ 2160: 'resolved', 2161: 'resolved' });
    const grown = { ...first, snippet: listing([3001]), timestamp: '2026-12-09T21:10:00Z' };
    texts[grown.threadId!] = undefined; // two messages now: the print view no longer gives one email's text

    expect((await withoutResolvedPagerDutyAlerts(gmail, feed(grown), [pagerDuty])).items).toEqual([grown]);
    expect(fetchMessageText).toHaveBeenCalledTimes(2);
    expect(runGmailAction).not.toHaveBeenCalled();
  });

  it('drops a reminder whose incidents are all resolved, remembers it and marks it read', async () => {
    statuses({ 2160: 'resolved', 2161: 'resolved' });

    const result = await withoutResolvedPagerDutyAlerts(gmail, feed(withText(reminder('r1', [2160, 2161]), [2160, 2161]), mail('m1')), [pagerDuty]);

    expect(result).toEqual(feed(mail('m1')));
    expect(fetchIncident).toHaveBeenCalledWith(pagerDuty, 2160);
    expect(fetchMessageText).toHaveBeenCalledWith(0, 'r1-hex');
    expect(Object.keys((await handledItemsItem.getValue())[gmail.id] ?? {})).toEqual(['r1']);
    expect(runGmailAction).toHaveBeenCalledWith(0, 'markRead', ['r1-hex']);
  });

  it('keeps it when any incident is still open, unknown, or the check fails', async () => {
    const original = feed(withText(reminder('r1', [2160, 2161]), [2160, 2161]));

    statuses({ 2160: 'resolved', 2161: 'acknowledged' });
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty])).toEqual(original);

    pagerDuty = { ...pagerDuty, apiToken: 'token-2' };
    statuses({ 2160: 'resolved' });
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty])).toEqual(original);

    pagerDuty = { ...pagerDuty, apiToken: 'token-3' };
    fetchIncident.mockRejectedValue(new Error('offline'));
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty])).toEqual(original);
    expect(runGmailAction).not.toHaveBeenCalled();
  });

  it("keeps an alert from another PagerDuty account whose number this account also has, resolved", async () => {
    statuses({ 42: 'resolved' }, () => 'Old staging alert');
    const original = feed(withText(reminder('r1', [42]), [42]));

    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty])).toEqual(original);
    expect(runGmailAction).not.toHaveBeenCalled();
  });

  it('reads the whole email once, and never settles from the preview alone', async () => {
    statuses({ 2160: 'resolved', 2161: 'resolved', 7: 'resolved' });
    // The preview names #2160 and, in its title, #7: as many as announced, but #2161 is cut off.
    const planted = mail('r9', { ...reminder('r9', [2160, 2161]), snippet: 'Incident #2160 Checkout errors, see incident #7 runbook' });
    texts['r9-hex'] = 'Incident #2160 Checkout errors, see incident #7 runbook Incident #2161 Payments backlog';

    expect(await withoutResolvedPagerDutyAlerts(gmail, feed(planted), [pagerDuty])).toEqual(feed(planted));
    await withoutResolvedPagerDutyAlerts(gmail, feed(planted), [pagerDuty]);
    expect(fetchMessageText).toHaveBeenCalledTimes(1);
    expect(fetchIncident).not.toHaveBeenCalled();
  });

  it("keeps it when the whole email can't be read", async () => {
    statuses({ 2160: 'resolved' });
    const original = (id: string) => feed(reminder(id, [2160]));

    texts['p1-hex'] = undefined; // signed out, or a longer thread
    expect(await withoutResolvedPagerDutyAlerts(gmail, original('p1'), [pagerDuty])).toEqual(original('p1'));

    fetchMessageText.mockRejectedValueOnce(new Error('offline'));
    expect(await withoutResolvedPagerDutyAlerts(gmail, original('p2'), [pagerDuty])).toEqual(original('p2'));

    const noThread = feed({ ...reminder('p3', [2160]), threadId: undefined });
    expect(await withoutResolvedPagerDutyAlerts(gmail, noThread, [pagerDuty])).toEqual(noThread);
    expect(fetchIncident).not.toHaveBeenCalled();
  });

  it('keeps it unless exactly one enabled account in the sender region could have sent it', async () => {
    statuses({ 2160: 'resolved' });
    const original = feed(withText(reminder('r1', [2160]), [2160]));
    const otherAccount = { ...pagerDuty, id: 'other', apiToken: 'other-token' };
    const sameAccountTwice = { ...pagerDuty, id: 'mine-only', onlyMine: true };

    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [])).toEqual(original);
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [{ ...pagerDuty, region: 'us' }])).toEqual(original);
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [{ ...pagerDuty, enabled: false }])).toEqual(original);
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty, otherAccount])).toEqual(original);
    expect(await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty, { ...otherAccount, enabled: false }])).toEqual(original);
    expect(fetchIncident).not.toHaveBeenCalled();
    expect(fetchMessageText).not.toHaveBeenCalled();

    expect((await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty, sameAccountTwice])).items).toEqual([]);
  });

  it('spends at most one budget of PagerDuty requests per check, and none after a failure', async () => {
    statuses({});
    const emails = Array.from({ length: 5 }, (_, index) => {
      const numbers = Array.from({ length: 20 }, (_, n) => index * 100 + n + 1);
      return withText(reminder(`b${index}`, numbers), numbers);
    });

    const budget = lookupBudget();
    await withoutResolvedPagerDutyAlerts(gmail, feed(...emails), [pagerDuty], budget);
    expect(fetchIncident).toHaveBeenCalledTimes(40);
    expect(budget.remaining).toBe(0);

    fetchIncident.mockReset().mockRejectedValue(new Error('PagerDuty: Rate Limit Exceeded'));
    pagerDuty = { ...pagerDuty, apiToken: 'fresh' };
    const failing = lookupBudget();
    await withoutResolvedPagerDutyAlerts(gmail, feed(...emails), [pagerDuty], failing);
    expect(fetchIncident.mock.calls.length).toBeLessThanOrEqual(40);
    expect(failing.remaining).toBe(0);
  });

  it('reuses answers: resolved for good, others for a while', async () => {
    statuses({ 2160: 'triggered' });
    const original = feed(withText(reminder('r1', [2160]), [2160]));

    await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty]);
    await withoutResolvedPagerDutyAlerts(gmail, original, [pagerDuty]);
    expect(fetchIncident).toHaveBeenCalledTimes(1);
  });

  it('still drops it when marking it read fails', async () => {
    statuses({ 2160: 'resolved' });
    runGmailAction.mockRejectedValue(new Error('signed out'));

    expect((await withoutResolvedPagerDutyAlerts(gmail, feed(withText(reminder('r1', [2160]), [2160])), [pagerDuty])).items).toEqual([]);
  });
});
