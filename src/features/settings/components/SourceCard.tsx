import { CheckCircle2, LoaderCircle, Trash2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Button, IconButton, SettingRow, Switch, TextInput } from '@/components/ui';
import { SourceIcon } from '@/components/SourceIcon';
import { fetchSource } from '@/features/polling/fetch-source';
import { defaultSourceName, ringsUntilHandled, type Source, type SourceState } from '@/features/sources';
import { AlertsEditor } from './AlertsEditor';
import { GmailFields } from './GmailFields';
import { PagerDutyFields } from './PagerDutyFields';

type TestResult = { status: 'running' } | { status: 'ok'; text: string } | { status: 'failed'; text: string };

export function SourceCard({
  source,
  state,
  onChange,
  onRemove,
}: {
  source: Source;
  state?: SourceState;
  onChange: (source: Source) => void;
  onRemove: () => void;
}) {
  const [test, setTest] = useState<TestResult>();

  const testConnection = async () => {
    setTest({ status: 'running' });
    try {
      const result = await fetchSource(source);
      const noun = source.kind === 'gmail' ? 'unread' : 'open';
      const who = result.accountLabel ? `${result.accountLabel}: ` : '';
      setTest({ status: 'ok', text: `${who}${result.count} ${noun}` });
    } catch (error) {
      setTest({ status: 'failed', text: error instanceof Error ? error.message : String(error) });
    }
  };

  return (
    <article className="overflow-hidden rounded-lg border border-line bg-panel">
      <header className="flex items-center gap-2.5 border-b border-line px-3 py-2">
        <SourceIcon kind={source.kind} />
        <TextInput
          aria-label="Name"
          className="h-7 flex-1 border-transparent bg-transparent px-1.5 font-medium hover:border-line-strong"
          value={source.name}
          placeholder={state?.accountLabel || defaultSourceName(source)}
          onChange={(event) => onChange({ ...source, name: event.target.value })}
        />
        <Switch label="Enabled" checked={source.enabled} onChange={(enabled) => onChange({ ...source, enabled })} />
        <IconButton label="Remove" onClick={onRemove} className="hover:text-danger">
          <Trash2 strokeWidth={1.75} />
        </IconButton>
      </header>

      <div className="divide-y divide-line">
        {source.kind === 'gmail' ? (
          <GmailFields source={source} onChange={onChange} />
        ) : (
          <PagerDutyFields source={source} onChange={onChange} />
        )}
        <SettingRow label="Connection" hint={test && test.status !== 'running' ? <TestStatus result={test} /> : 'Check this account now.'}>
          <Button onClick={() => void testConnection()} disabled={test?.status === 'running'}>
            {test?.status === 'running' && <LoaderCircle className="animate-spin" />} Test connection
          </Button>
        </SettingRow>
      </div>

      <h3 className="border-t border-line bg-white/[0.015] px-4 pt-3 pb-1.5 text-[13px] font-medium text-fg-subtle">
        Alerts for new items
      </h3>
      <div className="divide-y divide-line bg-white/[0.015]">
        <AlertsEditor
          alerts={source.alerts}
          onChange={(alerts) => onChange({ ...source, alerts })}
          ring={
            source.kind === 'pagerduty'
              ? { value: ringsUntilHandled(source), onChange: (ringUntilHandled) => onChange({ ...source, ringUntilHandled }) }
              : undefined
          }
        />
      </div>
    </article>
  );
}

function TestStatus({ result }: { result: Exclude<TestResult, { status: 'running' }> }) {
  const ok = result.status === 'ok';
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <span className={`inline-flex items-center gap-1 ${ok ? 'text-success' : 'text-danger'}`}>
      <Icon className="size-3.5" /> {result.text}
    </span>
  );
}
