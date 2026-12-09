import { describe, expect, it } from 'vitest';
import type { FeedItem } from '../sources/sources.types';
import { allIncidentNumbers, incidentNumbers, isFullyResolved, isPagerDutyAlertEmail, regionOfSender } from './pagerduty-mail';

const email = (overrides: Partial<FeedItem> = {}): FeedItem => ({
  id: 'm1',
  title: '[PagerDuty Low-Urgency ALERT] You have 3 TRIGGERED Incidents (a42c8)',
  author: 'PagerDuty',
  authorEmail: 'no-reply@eu.pagerduty.com',
  snippet: 'Incident #2160 Claude asks (4/4) Incident #2161 Disk full Incident #2160',
  url: 'https://mail.google.com/mail/u/0/#inbox/abc',
  timestamp: '2026-12-09T20:35:00Z',
  urgent: false,
  ...overrides,
});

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

  it('reads each incident number once, from the subject and the snippet', () => {
    expect(incidentNumbers(email())).toEqual([2160, 2161]);
    expect(incidentNumbers(email({ title: '[PagerDuty ALERT] Incident #77 triggered', snippet: 'Order #12 failed' }))).toEqual([77]);
    expect(incidentNumbers(email({ snippet: 'You have 3 triggered incidents' }))).toEqual([]);
  });

  it('trusts the numbers only when they are all the incidents the subject announces', () => {
    expect(allIncidentNumbers(email({ title: '[PagerDuty ALERT] You have 2 TRIGGERED Incidents (a42c8)' }))).toEqual([2160, 2161]);
    expect(allIncidentNumbers(email())).toBeUndefined(); // 3 announced, 2 in the snippet
    expect(allIncidentNumbers(email({ title: '[PagerDuty ALERT] Incident #77 triggered', snippet: '' }))).toEqual([77]);
    expect(allIncidentNumbers(email({ title: '[PagerDuty ALERT] Incident #77 triggered' }))).toBeUndefined();
    expect(allIncidentNumbers(email({ title: '[PagerDuty ALERT] Something happened' }))).toBeUndefined();
  });

  it('tells the EU service region from the sender', () => {
    expect(regionOfSender(email())).toBe('eu');
    expect(regionOfSender(email({ authorEmail: 'no-reply@pagerduty.com' }))).toBe('us');
  });
});

describe('isFullyResolved', () => {
  it('is quiet only when every incident is known and resolved', () => {
    expect(isFullyResolved(['resolved', 'resolved'])).toBe(true);
    expect(isFullyResolved(['resolved', 'triggered'])).toBe(false);
    expect(isFullyResolved(['resolved', undefined])).toBe(false);
    expect(isFullyResolved([])).toBe(false);
  });
});
