import { useState } from 'react';
import { Field, Select, TextInput } from '@/components/ui';
import { GMAIL_LABEL_PRESETS } from '@/features/gmail';
import type { GmailSource } from '@/features/sources';

const CUSTOM_LABEL = 'custom';
const isPreset = (label: string) => GMAIL_LABEL_PRESETS.some((preset) => preset.value === label);

export function GmailFields({ source, onChange }: { source: GmailSource; onChange: (source: GmailSource) => void }) {
  const [customLabel, setCustomLabel] = useState(() => !isPreset(source.label));

  const chooseFolder = (value: string) => {
    setCustomLabel(value === CUSTOM_LABEL);
    onChange({ ...source, label: value === CUSTOM_LABEL ? '' : value });
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Account number" hint={`The N in mail.google.com/mail/u/N; 0 is the first account you signed in with.`}>
        <TextInput
          type="number"
          min={0}
          max={9}
          value={source.accountIndex}
          onChange={(event) => onChange({ ...source, accountIndex: clampIndex(event.target.valueAsNumber) })}
        />
      </Field>

      <Field label="Unread in">
        <Select value={customLabel ? CUSTOM_LABEL : source.label} onChange={(event) => chooseFolder(event.target.value)}>
          {GMAIL_LABEL_PRESETS.map((preset) => (
            <option key={preset.value} value={preset.value}>
              {preset.label}
            </option>
          ))}
          <option value={CUSTOM_LABEL}>A label…</option>
        </Select>
      </Field>

      {customLabel && (
        <Field label="Label name" hint="As it appears in Gmail, for example work or receipts.">
          <TextInput
            value={source.label}
            placeholder="work"
            onChange={(event) => onChange({ ...source, label: event.target.value.trim() })}
          />
        </Field>
      )}
    </div>
  );
}

function clampIndex(value: number): number {
  return Number.isFinite(value) ? Math.min(9, Math.max(0, Math.trunc(value))) : 0;
}
