import { describe, expect, it } from 'vitest';
import { isAllowedUrl } from './safe-url';

describe('isAllowedUrl', () => {
  it('opens https pages of Gmail and of PagerDuty accounts', () => {
    expect(isAllowedUrl('https://mail.google.com/mail/u/1/#inbox/18c0ffee')).toBe(true);
    expect(isAllowedUrl('https://acme.pagerduty.com/incidents/PINC1')).toBe(true);
    expect(isAllowedUrl('https://app.eu.pagerduty.com/incidents')).toBe(true);
  });

  it('opens nothing else, whatever a feed or API answers', () => {
    for (const url of [
      'https://evil.example/phish',
      'https://mail.google.com.evil.example/',
      'https://pagerduty.com.evil.example/',
      'https://evilpagerduty.com/',
      'https://mail.google.com@evil.example/',
      'https://user:pass@acme.pagerduty.com/',
      'https://mail.google.com:8443/',
      'http://mail.google.com/',
      'javascript:alert(1)',
      'data:text/html,hi',
      'chrome://settings',
      'not a url',
      '',
      undefined,
    ]) {
      expect(isAllowedUrl(url), String(url)).toBe(false);
    }
  });
});
