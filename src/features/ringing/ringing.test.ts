import { describe, expect, it } from 'vitest';
import { createGmailSource, createPagerDutySource } from '../sources/sources.factory';
import type { FeedItem, SourceState } from '../sources/sources.types';
import { pruneSilenced, ringingIncidents } from './ringing';

const incident = (id: string, urgent: boolean): FeedItem => ({
  id,
  urgent,
  title: id,
  author: 'Checkout API',
  snippet: '',
  url: 'https://acme.pagerduty.com/incidents/x',
  timestamp: '2026-12-09T09:00:00Z',
  status: urgent ? 'triggered' : 'acknowledged',
});

const pagerDuty = createPagerDutySource();
const states: Record<string, SourceState> = {
  [pagerDuty.id]: { items: [incident('P1', true), incident('P2', false), incident('P3', true)], count: 3 },
};
const ids = (sources = [pagerDuty], silenced = {}) => ringingIncidents(sources, states, silenced).map(({ item }) => item.id);

describe('ringingIncidents', () => {
  it('rings for triggered incidents that are not silenced', () => {
    expect(ids()).toEqual(['P1', 'P3']);
    expect(ids([pagerDuty], { [pagerDuty.id]: ['P1'] })).toEqual(['P3']);
  });

  it('stays quiet when the account is off, silent or set not to ring', () => {
    expect(ids([{ ...pagerDuty, enabled: false }])).toEqual([]);
    expect(ids([{ ...pagerDuty, alerts: { ...pagerDuty.alerts, sound: 'none' } }])).toEqual([]);
    expect(ids([{ ...pagerDuty, ringUntilHandled: false }])).toEqual([]);
  });

  it('keeps ringing for the incidents last seen when a check fails, instead of going quiet', () => {
    const failing = { [pagerDuty.id]: { ...states[pagerDuty.id]!, error: 'Rate limited' } };
    expect(ringingIncidents([pagerDuty], failing, {}).map(({ item }) => item.id)).toEqual(['P1', 'P3']);
  });

  it('never rings for email', () => {
    const gmail = createGmailSource();
    expect(ringingIncidents([gmail], { [gmail.id]: { items: [incident('m1', true)], count: 1 } }, {})).toEqual([]);
  });
});

describe('pruneSilenced', () => {
  it('forgets a silence once its incident is no longer triggered', () => {
    expect(pruneSilenced({ [pagerDuty.id]: ['P1', 'P2'], gone: ['X'] }, states)).toEqual({ [pagerDuty.id]: ['P1'] });
  });
});
