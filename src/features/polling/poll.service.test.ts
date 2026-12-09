import { fakeBrowser } from 'wxt/testing/fake-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gmailEntryXml, gmailFeedXml, incident } from '@/test/fixtures';
import { createGmailSource, createPagerDutySource } from '../sources/sources.factory';
import { settingsItem, sourceStatesItem } from '../sources/sources.storage';
import { pollAll, sourcesWithNewList, startOver } from './poll.service';

const { playSoundOffscreen, startRingingOffscreen, stopRingingOffscreen } = vi.hoisted(() => ({
  playSoundOffscreen: vi.fn(),
  startRingingOffscreen: vi.fn(),
  stopRingingOffscreen: vi.fn(),
}));
vi.mock('../alerts/offscreen-audio', () => ({ playSoundOffscreen, startRingingOffscreen, stopRingingOffscreen }));
vi.mock('../gmail/gmail.actions', () => ({ runGmailAction: vi.fn() }));

const gmail = createGmailSource(0);
const pagerDuty = { ...createPagerDutySource(), apiToken: 'token' };

function serve({
  mail,
  incidents,
  statusByNumber = {},
}: {
  mail: string[];
  incidents: ReturnType<typeof incident>[];
  statusByNumber?: Record<string, string>;
}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      // Gmail's print view of a reminder: its thread id is the incident number it names.
      const printView = /view=pt&.*&msg=(\d+)$/.exec(url);
      if (printView) return new Response(`<table class="message"><tr><td>Incident #${printView[1]} Checkout errors</td></tr></table>`);
      if (url.startsWith('https://mail.google.com')) return new Response(gmailFeedXml('me@example.com', mail));
      const lookup = /\/incidents\/(\d+)$/.exec(url);
      if (lookup) return Response.json({ incident: incident({ status: statusByNumber[lookup[1]!] as never, title: 'Checkout errors' }) });
      const statuses = new URL(url).searchParams.getAll('statuses[]');
      const matching = incidents.filter((each) => statuses.includes(each.status));
      return Response.json({ incidents: matching, total: matching.length });
    }),
  );
}

const firstMail = gmailEntryXml({ id: 'm1', subject: 'Hello', issued: '2026-12-09T09:00:00Z' });
const secondMail = gmailEntryXml({ id: 'm2', subject: 'Invoice', issued: '2026-12-09T10:00:00Z' });

describe('pollAll', () => {
  beforeEach(async () => {
    fakeBrowser.reset();
    playSoundOffscreen.mockClear();
    startRingingOffscreen.mockClear();
    stopRingingOffscreen.mockClear();
    await settingsItem.setValue({ pollMinutes: 1, sources: [gmail, pagerDuty] });
  });

  it('stores every source, sets the badge and stays quiet on the first check', async () => {
    serve({ mail: [firstMail], incidents: [incident({ status: 'acknowledged' })] });

    await pollAll();

    const states = await sourceStatesItem.getValue();
    expect(states[gmail.id]).toMatchObject({ count: 1, accountLabel: 'me@example.com' });
    expect(states[pagerDuty.id]).toMatchObject({ count: 1 });
    expect(await fakeBrowser.action.getBadgeText({})).toBe('2');
    expect(fakeBrowser.notifications.getAllCreateOptions()).toEqual({});
    expect(playSoundOffscreen).not.toHaveBeenCalled();
  });

  it('notifies and plays each source sound for new items only', async () => {
    serve({ mail: [firstMail], incidents: [] });
    await pollAll();

    serve({ mail: [secondMail, firstMail], incidents: [incident()] });
    await pollAll();

    const notifications = fakeBrowser.notifications.getAllCreateOptions();
    expect(Object.keys(notifications).sort()).toEqual([`${gmail.id}:m2`, `${pagerDuty.id}:PINC1`].sort());
    expect(notifications[`${gmail.id}:m2`]).toMatchObject({ title: 'Jane Doe', message: 'Invoice', requireInteraction: false });
    expect(notifications[`${pagerDuty.id}:PINC1`]).toMatchObject({ title: 'Database CPU at 95%', requireInteraction: true, priority: 2 });
    expect(playSoundOffscreen).toHaveBeenCalledTimes(1);
    expect(playSoundOffscreen).toHaveBeenCalledWith(expect.objectContaining({ sound: 'chime' }));
    // The triggered incident rings on repeat instead of a one-off alarm.
    expect(startRingingOffscreen).toHaveBeenCalledWith(expect.objectContaining({ sound: 'alarm' }));
    expect(await fakeBrowser.action.getBadgeText({})).toBe('3');
  });

  it('still notifies when starting the ring fails, so no new item is lost', async () => {
    serve({ mail: [firstMail], incidents: [] });
    await pollAll();
    startRingingOffscreen.mockRejectedValueOnce(new Error('Only a single offscreen document may be created.'));

    serve({ mail: [secondMail, firstMail], incidents: [incident()] });
    await pollAll();

    expect(Object.keys(fakeBrowser.notifications.getAllCreateOptions()).sort()).toEqual([`${gmail.id}:m2`, `${pagerDuty.id}:PINC1`].sort());
    expect(playSoundOffscreen).toHaveBeenCalled();
  });

  it('still rings and notifies when storage is full', async () => {
    serve({ mail: [firstMail], incidents: [] });
    await pollAll();
    vi.spyOn(sourceStatesItem, 'setValue').mockRejectedValue(new Error('QUOTA_BYTES quota exceeded'));

    serve({ mail: [firstMail], incidents: [incident()] });
    await pollAll();

    expect(startRingingOffscreen).toHaveBeenCalled();
    expect(Object.keys(fakeBrowser.notifications.getAllCreateOptions())).toEqual([`${pagerDuty.id}:PINC1`]);
    vi.restoreAllMocks();
  });

  it('keeps the other sources working when one fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.startsWith('https://mail.google.com')
          ? new Response('', { status: 401 })
          : Response.json(url.includes('triggered') ? { incidents: [incident()], total: 1 } : { incidents: [], total: 0 }),
      ),
    );

    await pollAll();

    const states = await sourceStatesItem.getValue();
    expect(states[gmail.id]?.error).toBe('Not signed in to this Gmail account');
    expect(states[pagerDuty.id]?.count).toBe(1);
    expect(await fakeBrowser.action.getBadgeText({})).toBe('1');
  });

  it('skips disabled sources and respects desktop alerts being off', async () => {
    await settingsItem.setValue({
      pollMinutes: 1,
      sources: [{ ...gmail, alerts: { ...gmail.alerts, desktop: false } }, { ...pagerDuty, enabled: false }],
    });
    serve({ mail: [firstMail], incidents: [] });
    await pollAll();
    serve({ mail: [secondMail, firstMail], incidents: [] });
    await pollAll();

    expect(Object.keys(await sourceStatesItem.getValue())).toEqual([gmail.id]);
    expect(fakeBrowser.notifications.getAllCreateOptions()).toEqual({});
    expect(playSoundOffscreen).toHaveBeenCalledTimes(1);
  });

  it('rings while an incident is triggered and stops once it is acknowledged', async () => {
    serve({ mail: [], incidents: [incident()] });
    await pollAll();
    expect(startRingingOffscreen).toHaveBeenCalledTimes(1);

    serve({ mail: [], incidents: [incident({ status: 'acknowledged' })] });
    await pollAll();
    expect(stopRingingOffscreen).toHaveBeenCalled();
    expect(startRingingOffscreen).toHaveBeenCalledTimes(1);
  });

  it('rings for an incident without waiting for a mailbox that is slow to answer', async () => {
    let answerMail: (response: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url.startsWith('https://mail.google.com')
          ? new Promise<Response>((resolve) => (answerMail = resolve))
          : Promise.resolve(Response.json(url.includes('triggered') ? { incidents: [incident()], total: 1 } : { incidents: [], total: 0 })),
      ),
    );

    const poll = pollAll();
    await vi.waitFor(() => expect(startRingingOffscreen).toHaveBeenCalled());
    expect((await sourceStatesItem.getValue())[pagerDuty.id]?.items).toHaveLength(1);

    answerMail(new Response(gmailFeedXml('me@example.com', [])));
    await poll;
    expect(Object.keys(await sourceStatesItem.getValue())).toEqual(expect.arrayContaining([gmail.id, pagerDuty.id]));
  });

  it('keeps ringing for the last known incident while a check fails', async () => {
    serve({ mail: [], incidents: [incident()] });
    await pollAll();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: { message: 'Rate Limit Exceeded' } }, { status: 429 })));
    await pollAll();

    expect(stopRingingOffscreen).not.toHaveBeenCalled();
    expect((await sourceStatesItem.getValue())[pagerDuty.id]?.error).toBe('PagerDuty: Rate Limit Exceeded');
    expect(await fakeBrowser.action.getBadgeBackgroundColor({})).toEqual([220, 38, 38, 255]);
  });

  it('starts a source over once its token or filters change, so incidents seen with the old ones stop ringing', async () => {
    serve({ mail: [], incidents: [incident()] });
    await pollAll();
    const changed = { ...pagerDuty, apiToken: 'another-token' };
    await settingsItem.setValue({ pollMinutes: 1, sources: [gmail, changed] });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })));

    startOver(sourcesWithNewList([gmail, changed], [gmail, pagerDuty]));
    await pollAll();

    expect((await sourceStatesItem.getValue())[pagerDuty.id]?.items).toEqual([]);
    expect(stopRingingOffscreen).toHaveBeenCalled();
  });

  it("stays quiet for PagerDuty's reminder email once its incident is resolved, but not while it is open", async () => {
    const reminder = (id: string, number: number) =>
      gmailEntryXml({
        id,
        messageId: String(number),
        subject: '[PagerDuty ALERT] You have 1 TRIGGERED Incident (a42c8)',
        summary: `Incident #${number} Checkout errors`,
        issued: '2026-12-09T20:35:00Z',
        from: { name: 'PagerDuty', email: 'no-reply@pagerduty.com' },
      });
    serve({ mail: [firstMail], incidents: [] });
    await pollAll();

    serve({ mail: [reminder('r1', 2160), reminder('r2', 2161), firstMail], incidents: [], statusByNumber: { 2160: 'resolved', 2161: 'triggered' } });
    await pollAll();

    const listed = (await sourceStatesItem.getValue())[gmail.id]?.items.map((item) => item.id);
    expect(listed).toEqual(['r2', 'm1']);
    expect(Object.keys(fakeBrowser.notifications.getAllCreateOptions())).toEqual([`${gmail.id}:r2`]);
  });
});
