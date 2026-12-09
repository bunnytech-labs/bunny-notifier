import clsx from 'clsx';
import { AlertCircle, CheckCheck, ChevronRight, ExternalLink, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, IconButton } from '@/components/ui';
import { requestMarkAllRead } from '@/features/messaging';
import { SourceIcon } from '@/components/SourceIcon';
import { sourceDisplayName, type Source, type SourceState } from '@/features/sources';
import { toggleSection } from '../inbox.storage';
import { openPage, openSettings } from '../open-page';
import { ItemRow } from './ItemRow';

const EMPTY_TEXT = { gmail: 'No unread mail', pagerduty: 'No open incidents' };
const KIND_LABEL = { gmail: 'Gmail', pagerduty: 'PagerDuty' };
const KIND_SUBTITLE = { gmail: 'Gmail', pagerduty: 'Open incidents' };

export function SourceSection({
  source,
  state,
  expanded,
  onError,
}: {
  source: Source;
  state?: SourceState;
  expanded: boolean;
  onError: (message: string) => void;
}) {
  const name = sourceDisplayName(source, state);
  const subtitle = state?.accountLabel && state.accountLabel !== name ? state.accountLabel : KIND_SUBTITLE[source.kind];
  const hiddenCount = state && !state.error ? state.count - state.items.length : 0;

  return (
    <section className="border-b border-line last:border-b-0">
      <header className="sticky top-0 z-10 flex items-center gap-1.5 bg-canvas/90 py-2 pr-3 pl-2 backdrop-blur">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => void toggleSection(source)}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-hover"
        >
          <ChevronRight
            className={clsx('size-3.5 shrink-0 text-fg-subtle transition-transform duration-150', expanded && 'rotate-90')}
          />
          <SourceIcon kind={source.kind} />
          <span className="truncate text-sm font-medium text-fg">{name}</span>
          <span className="truncate text-[13px] text-fg-subtle">{subtitle}</span>
          {state && !state.error && <CountPill count={state.count} urgent={state.items.some((item) => item.urgent)} />}
        </button>
        {source.kind === 'gmail' && !!state?.count && !state.error && (
          <MarkAllReadButton sourceId={source.id} count={state.count} onError={onError} />
        )}
        <IconButton
          label={`Open ${KIND_LABEL[source.kind]}`}
          onClick={() => void openPage(state?.homeUrl)}
          disabled={!state?.homeUrl}
        >
          <ExternalLink strokeWidth={1.75} />
        </IconButton>
      </header>

      {state?.error ? (
        <ErrorNotice source={source} state={state} />
      ) : (
        expanded && <SectionBody source={source} state={state} onError={onError} />
      )}

      {expanded && hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => void openPage(state?.homeUrl)}
          className="mb-2 ml-10 cursor-pointer text-[13px] text-fg-subtle transition-colors hover:text-fg"
        >
          +{hiddenCount} more in {KIND_LABEL[source.kind]}
        </button>
      )}
    </section>
  );
}

function SectionBody({
  source,
  state,
  onError,
}: {
  source: Source;
  state?: SourceState;
  onError: (message: string) => void;
}) {
  if (!state) {
    return (
      <p className="flex items-center gap-2 px-10 pb-3 text-[13px] text-fg-subtle">
        <LoaderCircle className="size-3.5 animate-spin" /> Checking…
      </p>
    );
  }
  if (state.items.length === 0) return <p className="px-10 pb-3 text-[13px] text-fg-subtle">{EMPTY_TEXT[source.kind]}</p>;

  return (
    <ul className="pb-1.5">
      {state.items.map((item) => (
        <ItemRow key={item.id} item={item} source={source} onError={onError} />
      ))}
    </ul>
  );
}

function ErrorNotice({ source, state }: { source: Source; state: SourceState }) {
  const fixInGmail = source.kind === 'gmail' && state.homeUrl;
  return (
    <div className="mx-3 mb-2.5 flex items-center gap-2 rounded-md border border-warning/20 bg-warning/8 px-2.5 py-2 text-[13px] text-warning">
      <AlertCircle className="size-3.5 shrink-0" />
      <span className="flex-1 text-fg-muted">{state.error}</span>
      <button
        type="button"
        className="shrink-0 cursor-pointer font-medium text-fg underline-offset-2 hover:underline"
        onClick={() => void (fixInGmail ? openPage(state.homeUrl) : openSettings())}
      >
        {fixInGmail ? 'Sign in' : 'Settings'}
      </button>
    </div>
  );
}

function CountPill({ count, urgent }: { count: number; urgent: boolean }) {
  if (count === 0) return null;
  return (
    <span
      className={clsx(
        'ml-auto shrink-0 rounded-full px-1.5 text-xs leading-[18px] font-medium tabular-nums',
        urgent ? 'bg-danger/15 text-[#ff8a8a]' : 'bg-white/8 text-fg-muted',
      )}
    >
      {count}
    </span>
  );
}

/** Two clicks: the first asks "Mark N as read?", the second does it. */
function MarkAllReadButton({ sourceId, count, onError }: { sourceId: string; count: number; onError: (message: string) => void }) {
  const [step, setStep] = useState<'idle' | 'confirm' | 'busy'>('idle');

  useEffect(() => {
    if (step !== 'confirm') return;
    const reset = setTimeout(() => setStep('idle'), 4000);
    return () => clearTimeout(reset);
  }, [step]);

  const markAll = async () => {
    setStep('busy');
    const result = await requestMarkAllRead(sourceId).catch((error: Error) => ({ ok: false, error: error.message }));
    setStep('idle');
    if (!result.ok) onError(result.error ?? 'Could not mark these emails as read');
  };

  if (step === 'idle') {
    return (
      <IconButton label="Mark all as read" onClick={() => setStep('confirm')}>
        <CheckCheck strokeWidth={1.75} />
      </IconButton>
    );
  }
  return (
    <Button variant="primary" className="h-6 px-2 text-[13px]" disabled={step === 'busy'} onClick={() => void markAll()}>
      {step === 'busy' ? <LoaderCircle className="animate-spin" /> : <CheckCheck />}
      Mark {count} as read
    </Button>
  );
}
