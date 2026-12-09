import { fetchGmail } from '../gmail';
import { fetchPagerDuty } from '../pagerduty';
import type { FetchResult, Source } from '../sources/sources.types';

export function fetchSource(source: Source): Promise<FetchResult> {
  switch (source.kind) {
    case 'gmail':
      return fetchGmail(source);
    case 'pagerduty':
      return fetchPagerDuty(source);
  }
}
