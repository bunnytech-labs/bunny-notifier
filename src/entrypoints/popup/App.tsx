import { AlertCircle, RefreshCw, Settings as SettingsIcon, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button, IconButton } from '@/components/ui';
import { SourceSection, expandedSourcesItem, openSettings } from '@/features/inbox';
import { requestPollNow } from '@/features/messaging';
import { settingsItem, sourceStatesItem } from '@/features/sources';
import { useStorageValue } from '@/hooks/use-storage-value';
import { formatAge } from '@/utils/format-time';

export default function App() {
  const settings = useStorageValue(settingsItem);
  const states = useStorageValue(sourceStatesItem) ?? {};
  const expanded = useStorageValue(expandedSourcesItem) ?? [];
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string>();

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await requestPollNow().catch(console.error);
    setRefreshing(false);
  }, []);

  useEffect(() => void refresh(), [refresh]);

  const sources = settings?.sources.filter((source) => source.enabled) ?? [];
  const total = sources.reduce((sum, source) => sum + (states[source.id]?.error ? 0 : states[source.id]?.count ?? 0), 0);
  const lastChecked = Math.min(...sources.map((source) => states[source.id]?.lastChecked ?? Infinity));

  return (
    <div className="flex max-h-[600px] w-[440px] flex-col bg-canvas">
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-3">
        <img src="/icons/icon.svg" alt="" className="size-5" />
        <h1 className="text-[13px] font-semibold text-fg">Notifications</h1>
        {total > 0 && <span className="text-[13px] text-fg-subtle tabular-nums">{total}</span>}
        <div className="ml-auto flex items-center gap-0.5">
          <IconButton label="Check now" onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw strokeWidth={1.75} className={refreshing ? 'animate-spin' : undefined} />
          </IconButton>
          <IconButton label="Settings" onClick={() => void openSettings()}>
            <SettingsIcon strokeWidth={1.75} />
          </IconButton>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        {settings && sources.length === 0 ? (
          <EmptyState />
        ) : (
          sources.map((source) => (
            <SourceSection
              key={source.id}
              source={source}
              state={states[source.id]}
              expanded={expanded.includes(source.id)}
              onError={setToast}
            />
          ))
        )}
      </main>

      {toast && (
        <div className="mx-3 mb-2 flex items-center gap-2 rounded-md border border-danger/25 bg-danger/10 px-2.5 py-1.5 text-xs text-fg-muted">
          <AlertCircle className="size-3.5 shrink-0 text-danger" />
          <span className="flex-1">{toast}</span>
          <IconButton label="Dismiss" onClick={() => setToast(undefined)} className="size-5 [&_svg]:size-3">
            <X />
          </IconButton>
        </div>
      )}

      {Number.isFinite(lastChecked) && (
        <footer className="flex h-8 shrink-0 items-center border-t border-line px-3 text-[11px] text-fg-subtle">
          Checked {formatAge(lastChecked) === 'now' ? 'just now' : `${formatAge(lastChecked)} ago`}
        </footer>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-3 px-10 py-12 text-center">
      <img src="/icons/icon.svg" alt="" className="size-10 opacity-90" />
      <p className="text-[13px] text-fg-muted">Add a Gmail account or PagerDuty to see notifications here.</p>
      <Button variant="primary" onClick={() => void openSettings()}>
        Open settings
      </Button>
    </div>
  );
}
