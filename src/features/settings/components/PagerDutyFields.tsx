import { Field, Select, TextInput, Toggle } from '@/components/ui';
import type { PagerDutyRegion, PagerDutySource } from '@/features/sources';

const TOKEN_HELP_URL = 'https://support.pagerduty.com/main/docs/api-access-keys#generate-a-user-token-rest-api-key';

export function PagerDutyFields({
  source,
  onChange,
}: {
  source: PagerDutySource;
  onChange: (source: PagerDutySource) => void;
}) {
  const update = (patch: Partial<PagerDutySource>) => onChange({ ...source, ...patch });

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        label="API token"
        hint={
          <>
            A user token (My Profile → User Settings) or an account REST API key.{' '}
            <a href={TOKEN_HELP_URL} target="_blank" rel="noreferrer" className="text-blue-300 hover:underline">
              How to create one
            </a>
          </>
        }
      >
        <TextInput
          type="password"
          autoComplete="off"
          value={source.apiToken}
          placeholder="u+xxxxxxxxxxxxxxxx"
          onChange={(event) => update({ apiToken: event.target.value.trim() })}
        />
      </Field>

      <Field label="Region">
        <Select value={source.region} onChange={(event) => update({ region: event.target.value as PagerDutyRegion })}>
          <option value="us">US (api.pagerduty.com)</option>
          <option value="eu">EU (api.eu.pagerduty.com)</option>
        </Select>
      </Field>

      <div className="flex flex-col gap-3 sm:col-span-2">
        <Toggle
          label="Only incidents assigned to me"
          hint="Needs a user token."
          checked={source.onlyMine}
          onChange={(onlyMine) => update({ onlyMine })}
        />
        <Toggle
          label="High urgency only"
          checked={source.onlyHighUrgency}
          onChange={(onlyHighUrgency) => update({ onlyHighUrgency })}
        />
        <Toggle
          label="Include acknowledged incidents"
          hint="Triggered incidents are always included."
          checked={source.includeAcknowledged}
          onChange={(includeAcknowledged) => update({ includeAcknowledged })}
        />
      </div>
    </div>
  );
}
