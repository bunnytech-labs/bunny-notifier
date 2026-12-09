import { CheckCircle2, LoaderCircle, Trash2, XCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button, IconButton, TextInput, Toggle } from '@/components/ui';
import { SourceIcon } from '@/components/SourceIcon';
import { fetchSource } from '@/features/polling/fetch-source';
import { defaultSourceName, type Source, type SourceState } from '@/features/sources';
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
    <article className="rounded-xl border border-white/10 bg-white/[0.03]">
      <header className="flex items-center gap-3 border-b border-white/8 px-4 py-3">
        <SourceIcon kind={source.kind} />
        <TextInput
          aria-label="Name"
          className="max-w-xs border-transparent bg-transparent font-medium hover:border-white/10"
          value={source.name}
          placeholder={state?.accountLabel || defaultSourceName(source)}
          onChange={(event) => onChange({ ...source, name: event.target.value })}
        />
        <div className="ml-auto flex items-center gap-2">
          <Toggle label="On" checked={source.enabled} onChange={(enabled) => onChange({ ...source, enabled })} />
          <IconButton label="Remove" onClick={onRemove} className="hover:text-red-300">
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      </header>

      <div className="flex flex-col gap-5 px-4 py-4">
        {source.kind === 'gmail' ? (
          <GmailFields source={source} onChange={onChange} />
        ) : (
          <PagerDutyFields source={source} onChange={onChange} />
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void testConnection()} disabled={test?.status === 'running'}>
            Test connection
          </Button>
          {test && <TestStatus result={test} />}
        </div>

        <Subsection title="Alerts for new items">
          <AlertsEditor alerts={source.alerts} onChange={(alerts) => onChange({ ...source, alerts })} />
        </Subsection>
      </div>
    </article>
  );
}

function TestStatus({ result }: { result: TestResult }) {
  if (result.status === 'running') return <LoaderCircle className="size-4 animate-spin text-white/50" />;
  const ok = result.status === 'ok';
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <span className={`flex items-center gap-1.5 text-sm ${ok ? 'text-emerald-300' : 'text-red-300'}`}>
      <Icon className="size-4" /> {result.text}
    </span>
  );
}

function Subsection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-white/8 pt-4">
      <h3 className="text-xs font-semibold tracking-wide text-white/45 uppercase">{title}</h3>
      {children}
    </section>
  );
}
