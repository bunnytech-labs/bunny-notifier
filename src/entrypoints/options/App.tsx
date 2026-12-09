import { Plus, ScanSearch } from 'lucide-react';
import { useState } from 'react';
import { Button, Select, SettingRow } from '@/components/ui';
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
    // No name: the card and alerts then show the address the account actually serves on every check.
    addSources(missing.map((account) => createGmailSource(account.accountIndex)));
    setDetectStatus(detectSummary(accounts.length, missing.length));
  };

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-10 px-8 pt-14 pb-32">
      <header className="flex items-center gap-3.5">
        <img src="/icons/icon.svg" alt="" className="size-10" />
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-fg">Bunny Notifier</h1>
          <p className="text-sm text-fg-muted">Unread Gmail and open PagerDuty incidents in your toolbar.</p>
        </div>
      </header>

      <Section title="General">
        <div className="rounded-lg border border-line bg-panel">
          <SettingRow label="Check for new items" hint="The list also refreshes whenever you open it.">
            <Select
              aria-label="Check for new items"
              value={draft.pollMinutes}
              onChange={(event) => updateSettings((settings) => ({ ...settings, pollMinutes: Number(event.target.value) }))}
            >
              {POLL_OPTIONS.map((option) => (
                <option key={option.minutes} value={option.minutes}>
                  {option.label}
                </option>
              ))}
            </Select>
          </SettingRow>
        </div>
      </Section>

      <Section
        title="Accounts"
        actions={
          <>
            <Button variant="ghost" onClick={() => void findGmailAccounts()}>
              <ScanSearch /> Find Gmail accounts
            </Button>
            <Button onClick={() => addSources([createGmailSource(nextAccountIndex(draft))])}>
              <Plus /> Add Gmail
            </Button>
            <Button onClick={() => addSources([createPagerDutySource()])}>
              <Plus /> Add PagerDuty
            </Button>
          </>
        }
      >
        {detectStatus && <p className="text-sm text-fg-muted">{detectStatus}</p>}
        {draft.sources.length === 0 && (
          <p className="rounded-lg border border-dashed border-line-strong px-4 py-10 text-center text-sm text-fg-subtle">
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
      </Section>

      <p className="text-xs text-fg-muted">
        Provided as is, without warranty. Keep PagerDuty's own notifications on: don't rely on Bunny Notifier alone for
        on-call. Not affiliated with Google or PagerDuty.
      </p>

      {dirty && <SaveBar onSave={() => void save()} onDiscard={discard} />}
    </div>
  );
}

function Section({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <h2 className="mr-auto text-sm font-medium text-fg-muted">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

function SaveBar({ onSave, onDiscard }: { onSave: () => void; onDiscard: () => void }) {
  return (
    <div className="fixed inset-x-0 bottom-6 flex justify-center">
      <div className="flex items-center gap-3 rounded-lg border border-line-strong bg-raised py-1.5 pr-1.5 pl-4 shadow-2xl shadow-black/60">
        <span className="text-sm text-fg-muted">Unsaved changes</span>
        <Button variant="ghost" onClick={onDiscard}>
          Discard
        </Button>
        <Button variant="primary" onClick={onSave}>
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
