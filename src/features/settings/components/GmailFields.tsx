import { useState } from 'react';
import { Select, SettingRow, TextInput } from '@/components/ui';
import { GMAIL_LABEL_PRESETS } from '@/features/gmail';
import { quickActionOf, type GmailQuickAction, type GmailSource } from '@/features/sources';

const CUSTOM_LABEL = 'custom';
const isPreset = (label: string) => GMAIL_LABEL_PRESETS.some((preset) => preset.value === label);

export function GmailFields({ source, onChange }: { source: GmailSource; onChange: (source: GmailSource) => void }) {
  const [customLabel, setCustomLabel] = useState(() => !isPreset(source.label));

  const chooseFolder = (value: string) => {
    setCustomLabel(value === CUSTOM_LABEL);
    onChange({ ...source, label: value === CUSTOM_LABEL ? '' : value });
  };

  return (
    <>
      <SettingRow label="Account number" hint="The N in mail.google.com/mail/u/N; 0 is your first signed-in account.">
        <TextInput
          type="number"
          min={0}
          max={9}
          aria-label="Account number"
          className="w-16 text-right tabular-nums"
          value={source.accountIndex}
          onChange={(event) => onChange({ ...source, accountIndex: clampIndex(event.target.valueAsNumber) })}
        />
      </SettingRow>
      <SettingRow label="Unread in" hint="Which unread mail to count.">
        <Select
          aria-label="Unread in"
          value={customLabel ? CUSTOM_LABEL : source.label}
          onChange={(event) => chooseFolder(event.target.value)}
        >
          {GMAIL_LABEL_PRESETS.map((preset) => (
            <option key={preset.value} value={preset.value}>
              {preset.label}
            </option>
          ))}
          <option value={CUSTOM_LABEL}>A label…</option>
        </Select>
      </SettingRow>
      <SettingRow label="Email button" hint="The button shown on each email in the list.">
        <Select
          aria-label="Email button"
          value={quickActionOf(source)}
          onChange={(event) => onChange({ ...source, quickAction: event.target.value as GmailQuickAction })}
        >
          <option value="archive">Archive</option>
          <option value="markRead">Mark as read</option>
        </Select>
      </SettingRow>
      {customLabel && (
        <SettingRow label="Label name" hint="As it appears in Gmail, for example work.">
          <TextInput
            aria-label="Label name"
            className="w-44"
            value={source.label}
            placeholder="work"
            onChange={(event) => onChange({ ...source, label: event.target.value.trim() })}
          />
        </SettingRow>
      )}
    </>
  );
}

function clampIndex(value: number): number {
  return Number.isFinite(value) ? Math.min(9, Math.max(0, Math.trunc(value))) : 0;
}
