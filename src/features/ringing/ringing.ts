import type { FeedItem, PagerDutySource, Source, SourceState } from '../sources/sources.types';
import { ringsUntilHandled } from '../sources/sources.types';

export interface RingingIncident {
  source: PagerDutySource;
  item: FeedItem;
}

/** Source id → incident ids the user silenced. */
export type SilencedIncidents = Record<string, string[]>;

/**
 * Triggered PagerDuty incidents that should keep ringing: the account rings until handled,
 * has a sound, and the user has not silenced or opened the incident.
 */
export function ringingIncidents(
  sources: Source[],
  states: Record<string, SourceState>,
  silenced: SilencedIncidents,
): RingingIncident[] {
  return sources.flatMap((source) => {
    if (source.kind !== 'pagerduty' || !source.enabled || !ringsUntilHandled(source) || source.alerts.sound === 'none') {
      return [];
    }
    const state = states[source.id];
    if (!state || state.error) return [];
    const quiet = new Set(silenced[source.id] ?? []);
    return state.items.filter((item) => item.urgent && !quiet.has(item.id)).map((item) => ({ source, item }));
  });
}

/**
 * Keeps a silence only while its incident is still triggered, so an incident that is
 * acknowledged and later triggers again rings again.
 */
export function pruneSilenced(silenced: SilencedIncidents, states: Record<string, SourceState>): SilencedIncidents {
  return Object.fromEntries(
    Object.entries(silenced)
      .map(([sourceId, ids]) => {
        const triggered = new Set(states[sourceId]?.items.filter((item) => item.urgent).map((item) => item.id) ?? []);
        return [sourceId, ids.filter((id) => triggered.has(id))] as const;
      })
      .filter(([, ids]) => ids.length > 0),
  );
}
