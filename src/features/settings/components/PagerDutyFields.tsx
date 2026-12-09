import { Select, SettingRow, Switch, TextInput } from '@/components/ui';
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
    <>
      <SettingRow
        label="API token"
        hint={
          <>
            A user token or REST API key.{' '}
            <a href={TOKEN_HELP_URL} target="_blank" rel="noreferrer" className="text-fg-muted underline-offset-2 hover:text-fg hover:underline">
              How to create one
            </a>
          </>
        }
      >
        <TextInput
          type="password"
          autoComplete="off"
          aria-label="API token"
          className="w-60 font-mono text-[13px]"
          value={source.apiToken}
          placeholder="u+xxxxxxxxxxxxxxxx"
          onChange={(event) => update({ apiToken: event.target.value.trim() })}
        />
      </SettingRow>
      <SettingRow label="Your PagerDuty email" hint="Used to mark incidents Done with an account API key; user tokens don't need it.">
        <TextInput
          type="email"
          aria-label="Your PagerDuty email"
          className="w-60"
          value={source.fromEmail ?? ''}
          placeholder="you@company.com"
          onChange={(event) => update({ fromEmail: event.target.value.trim() })}
        />
      </SettingRow>
      <SettingRow label="Region">
        <Select aria-label="Region" value={source.region} onChange={(event) => update({ region: event.target.value as PagerDutyRegion })}>
          <option value="us">US</option>
          <option value="eu">EU</option>
        </Select>
      </SettingRow>
      <SettingRow label="Only my incidents" hint="Assigned to the token's owner; needs a user token.">
        <Switch label="Only my incidents" checked={source.onlyMine} onChange={(onlyMine) => update({ onlyMine })} />
      </SettingRow>
      <SettingRow label="High urgency only">
        <Switch
          label="High urgency only"
          checked={source.onlyHighUrgency}
          onChange={(onlyHighUrgency) => update({ onlyHighUrgency })}
        />
      </SettingRow>
      <SettingRow label="Include acknowledged" hint="Triggered incidents are always shown.">
        <Switch
          label="Include acknowledged"
          checked={source.includeAcknowledged}
          onChange={(includeAcknowledged) => update({ includeAcknowledged })}
        />
      </SettingRow>
    </>
  );
}
