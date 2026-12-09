import { Bell, Mail, ScanSearch, Siren } from 'lucide-react';
import { useState } from 'react';
import { Button, Field, Select } from '@/components/ui';
import { detectGmailAccounts } from '@/features/gmail';
import { SourceCard, useSettingsDraft } from '@/features/settings';
import {
  createGmailSource,
  createPagerDutySource,
  sourceStatesItem,
  type GmailSource,
  type Settings,
  type Source,
} from '@/features/sources';
import { useStorageValue } from '@/hooks/use-storage-value';

const POLL_OPTIONS = [
  { minutes: 0.5, label: 'Every 30 seconds' },
  { minutes: 1, label: 'Every minute' },
  { minutes: 2, label: 'Every 2 minutes' },
  { minutes: 5, label: 'Every 5 minutes' },
  { minutes: 15, label: 'Every 15 minutes' },
];

export default function App() {
  const { draft, dirty, updateSettings, updateSource, save, discard } = useSettingsDraft();
  const states = useStorageValue(sourceStatesItem) ?? {};
  const [detectStatus, setDetectStatus] = useState<string>();

  if (!draft) return null;

  const addSources = (sources: Source[]) =>
    updateSettings((settings) => ({ ...settings, sources: [...settings.sources, ...sources] }));
  const removeSource = (id: string) =>
    updateSettings((settings) => ({ ...settings, sources: settings.sources.filter((source) => source.id !== id) }));

  const findGmailAccounts = async () => {
    setDetectStatus('Looking for signed-in Gmail accounts…');
    const accounts = await detectGmailAccounts();
    const watched = new Set(gmailSources(draft).map((source) => source.accountIndex));
    const missing = accounts.filter((account) => !watched.has(account.accountIndex));
    addSources(missing.map((account) => createGmailSource(account.accountIndex, account.email)));
    setDetectStatus(detectSummary(accounts.length, missing.length));
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 px-6 pt-10 pb-28">
      <header className="flex items-center gap-3">
        <span className="inline-flex size-9 items-center justify-center rounded-lg bg-blue-600">
          <Bell className="size-5 text-white" />
        </span>
        <div>
          <h1 className="text-lg font-semibold">Bunny Notifier</h1>
          <p className="text-sm text-white/50">Unread Gmail and open PagerDuty incidents in your toolbar.</p>
        </div>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-white/70">Checking</h2>
        <div className="max-w-xs">
          <Field label="Check for new items">
            <Select
              value={draft.pollMinutes}
              onChange={(event) => updateSettings((settings) => ({ ...settings, pollMinutes: Number(event.target.value) }))}
            >
              {POLL_OPTIONS.map((option) => (
                <option key={option.minutes} value={option.minutes}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-sm font-semibold text-white/70">Accounts</h2>
          <Button onClick={() => void findGmailAccounts()}>
            <ScanSearch className="size-4" /> Find Gmail accounts
          </Button>
          <Button onClick={() => addSources([createGmailSource(nextAccountIndex(draft))])}>
            <Mail className="size-4" /> Add Gmail
          </Button>
          <Button onClick={() => addSources([createPagerDutySource()])}>
            <Siren className="size-4" /> Add PagerDuty
          </Button>
        </div>
        {detectStatus && <p className="text-sm text-white/50">{detectStatus}</p>}

        {draft.sources.length === 0 && (
          <p className="rounded-xl border border-dashed border-white/15 px-4 py-8 text-center text-sm text-white/45">
            No accounts yet. Sign in to Gmail in this browser, then choose Find Gmail accounts.
          </p>
        )}
        {draft.sources.map((source) => (
          <SourceCard
            key={source.id}
            source={source}
            state={states[source.id]}
            onChange={updateSource}
            onRemove={() => removeSource(source.id)}
          />
        ))}
      </section>

      <SaveBar dirty={dirty} onSave={() => void save()} onDiscard={discard} />
    </div>
  );
}

function SaveBar({ dirty, onSave, onDiscard }: { dirty: boolean; onSave: () => void; onDiscard: () => void }) {
  return (
    <div className="fixed inset-x-0 bottom-0 border-t border-white/10 bg-[#191919]/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center gap-2 px-6 py-3">
        <span className="mr-auto text-sm text-white/50">{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</span>
        <Button variant="ghost" onClick={onDiscard} disabled={!dirty}>
          Discard
        </Button>
        <Button variant="primary" onClick={onSave} disabled={!dirty}>
          Save
        </Button>
      </div>
    </div>
  );
}

function gmailSources(settings: Settings): GmailSource[] {
  return settings.sources.filter((source): source is GmailSource => source.kind === 'gmail');
}

function nextAccountIndex(settings: Settings): number {
  const used = new Set(gmailSources(settings).map((source) => source.accountIndex));
  let index = 0;
  while (used.has(index)) index++;
  return index;
}

function detectSummary(found: number, added: number): string {
  if (found === 0) return 'No signed-in Gmail accounts found. Sign in at mail.google.com in this browser first.';
  const accounts = `Found ${found} signed-in account${found === 1 ? '' : 's'}`;
  return added === 0 ? `${accounts}, all already added.` : `${accounts}; added ${added}. Save to start watching.`;
}
