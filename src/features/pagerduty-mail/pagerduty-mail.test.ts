import { describe, expect, it } from 'vitest';
import type { FeedItem } from '../sources/sources.types';
import { incidentNumbers, incidentNumbersIn, isPagerDutyAlertEmail, MAX_INCIDENTS_PER_EMAIL, namesIncident, regionOfSender } from './pagerduty-mail';

const email = (overrides: Partial<FeedItem> = {}): FeedItem => ({
  id: 'm1',
  title: '[PagerDuty Low-Urgency ALERT] You have 2 TRIGGERED Incidents (a42c8)',
  author: 'PagerDuty',
  authorEmail: 'no-reply@eu.pagerduty.com',
  snippet: 'Incident #2160 Claude asks (4/4)',
  url: 'https://mail.google.com/mail/u/0/#inbox/abc',
  timestamp: '2026-12-09T20:35:00Z',
  urgent: false,
  ...overrides,
});
const fullText = 'Incident #2160 Claude asks (4/4) Incident #2161 Disk full Incident #2160';

describe('PagerDuty alert emails', () => {
  it('recognises reminders from PagerDuty in any region and urgency', () => {
    expect(isPagerDutyAlertEmail(email())).toBe(true);
    expect(isPagerDutyAlertEmail(email({ title: '[PagerDuty ALERT] You have 1 TRIGGERED Incident (b77d1)', authorEmail: 'no-reply@pagerduty.com' }))).toBe(true);
  });

  it('ignores other PagerDuty mail and look-alike senders', () => {
    expect(isPagerDutyAlertEmail(email({ title: 'Your weekly PagerDuty report' }))).toBe(false);
    expect(isPagerDutyAlertEmail(email({ authorEmail: 'no-reply@pagerduty.com.example.net' }))).toBe(false);
    expect(isPagerDutyAlertEmail(email({ authorEmail: undefined }))).toBe(false);
  });

  it('reads each incident number once', () => {
    expect(incidentNumbers(fullText)).toEqual([2160, 2161]);
    expect(incidentNumbers('[PagerDuty ALERT] Incident #77 triggered Order #12 failed')).toEqual([77]);
    expect(incidentNumbers('You have 3 triggered incidents')).toEqual([]);
  });

  it('tells the EU service region from the sender', () => {
    expect(regionOfSender(email())).toBe('eu');
    expect(regionOfSender(email({ authorEmail: 'no-reply@pagerduty.com' }))).toBe('us');
  });
});

describe('incidentNumbersIn', () => {
  it('trusts the numbers only when the whole email names exactly the incidents the subject announces', () => {
    expect(incidentNumbersIn(email(), fullText)).toEqual([2160, 2161]);
    expect(incidentNumbersIn(email({ title: '[PagerDuty ALERT] You have 3 TRIGGERED Incidents (a42c8)' }), fullText)).toBeUndefined();
    expect(incidentNumbersIn(email({ title: '[PagerDuty ALERT] Incident #77 triggered' }), 'Disk full')).toEqual([77]);
    expect(incidentNumbersIn(email({ title: '[PagerDuty ALERT] Something happened' }), fullText)).toBeUndefined();
  });

  it('never settles from the preview: a number written into a title makes the count fail instead', () => {
    const planted = 'Incident #2160 Checkout errors, see incident #7 runbook Incident #2161 Payments queue backlog';
    expect(incidentNumbersIn(email(), planted)).toBeUndefined();
  });

  it(`leaves more than ${MAX_INCIDENTS_PER_EMAIL} incidents to alert, without looking any up`, () => {
    const many = Array.from({ length: 1000 }, (_, index) => `Incident #${index + 1} Down`).join(' ');
    expect(incidentNumbersIn(email({ title: '[PagerDuty ALERT] You have 1000 TRIGGERED Incidents (x)' }), many)).toBeUndefined();
  });
});

describe('namesIncident', () => {
  const acme = (title: string) => ({ title, accountHost: 'acme.pagerduty.com' });

  it('matches the incident title anywhere in the email, ignoring case and spacing', () => {
    expect(namesIncident(fullText, acme('Disk full'))).toBe(true);
    expect(namesIncident('Incident #42 PAYMENTS   api returning 500s', acme('Payments API returning 500s'))).toBe(true);
  });

  it("tells another account's incident with the same number apart", () => {
    expect(namesIncident('Incident #42 Payments API returning 500s', acme('Old staging alert'))).toBe(false);
    expect(namesIncident(fullText, acme(''))).toBe(false);
  });

  it('requires the account the email links to, when it links to one', () => {
    const linking = (host: string) => `Incident #42 Disk full https://${host}/incidents/Q1ABC`;
    expect(namesIncident(linking('acme.pagerduty.com'), acme('Disk full'))).toBe(true);
    expect(namesIncident(linking('other.pagerduty.com'), acme('Disk full'))).toBe(false);
    expect(namesIncident(`${linking('acme.pagerduty.com')} ${linking('other.pagerduty.com')}`, acme('Disk full'))).toBe(false);
  });

  it('accepts a long title cut short in the email', () => {
    const title = 'Checkout error rate above 5% in eu-west-1 for the last fifteen minutes';
    expect(namesIncident(`Incident #9 ${title.slice(0, 45)}…`, acme(title))).toBe(true);
  });
});
