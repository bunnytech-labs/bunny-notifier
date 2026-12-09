import { AlertCircle, ExternalLink, LoaderCircle } from 'lucide-react';
import { IconButton } from '@/components/ui';
import { SourceIcon } from '@/components/SourceIcon';
import { sourceDisplayName, type Source, type SourceState } from '@/features/sources';
import { openPage, openSettings } from '../open-page';
import { ItemRow } from './ItemRow';

const EMPTY_TEXT = { gmail: 'No unread mail', pagerduty: 'No open incidents' };
const KIND_LABEL = { gmail: 'Gmail', pagerduty: 'PagerDuty' };
const KIND_SUBTITLE = { gmail: 'Gmail', pagerduty: 'Open incidents' };

export function SourceSection({ source, state }: { source: Source; state?: SourceState }) {
  const name = sourceDisplayName(source, state);
  const subtitle = state?.accountLabel && state.accountLabel !== name ? state.accountLabel : KIND_SUBTITLE[source.kind];
  const hiddenCount = state && !state.error ? state.count - state.items.length : 0;

  return (
    <section className="border-b border-white/8 last:border-b-0">
      <header className="flex items-center gap-2.5 px-4 pt-3 pb-1.5">
        <SourceIcon kind={source.kind} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white/90">{name}</div>
          <div className="truncate text-xs text-white/40">{subtitle}</div>
        </div>
        {state && !state.error && <CountPill count={state.count} urgent={state.items.some((item) => item.urgent)} />}
        <IconButton label={`Open ${KIND_LABEL[source.kind]}`} onClick={() => void openPage(state?.homeUrl)} disabled={!state?.homeUrl}>
          <ExternalLink className="size-4" />
        </IconButton>
      </header>

      <SectionBody source={source} state={state} />

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => void openPage(state?.homeUrl)}
          className="w-full cursor-pointer px-4 pb-2.5 text-left text-xs text-blue-300/80 hover:text-blue-200"
        >
          +{hiddenCount} more in {KIND_LABEL[source.kind]}
        </button>
      )}
    </section>
  );
}

function SectionBody({ source, state }: { source: Source; state?: SourceState }) {
  if (!state) {
    return (
      <p className="flex items-center gap-2 px-4 pb-3 text-xs text-white/40">
        <LoaderCircle className="size-3.5 animate-spin" /> Checking…
      </p>
    );
  }
  if (state.error) return <ErrorNotice source={source} state={state} />;
  if (state.items.length === 0) return <p className="px-4 pb-3 text-xs text-white/40">{EMPTY_TEXT[source.kind]}</p>;

  return (
    <ul className="pb-1.5">
      {state.items.map((item) => (
        <ItemRow key={item.id} item={item} kind={source.kind} />
      ))}
    </ul>
  );
}

function ErrorNotice({ source, state }: { source: Source; state: SourceState }) {
  const fixInGmail = source.kind === 'gmail' && state.homeUrl;
  return (
    <div className="mx-4 mb-3 flex items-start gap-2 rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-200/90">
      <AlertCircle className="mt-px size-3.5 shrink-0" />
      <span className="flex-1">{state.error}</span>
      <button
        type="button"
        className="shrink-0 cursor-pointer font-medium text-amber-100 underline-offset-2 hover:underline"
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
      className={`rounded-full px-2 py-0.5 text-xs font-semibold text-white ${urgent ? 'bg-red-600' : 'bg-blue-600'}`}
    >
      {count}
    </span>
  );
}
