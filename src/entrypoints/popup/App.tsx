import { AlertCircle, BellOff, BellRing, RefreshCw, Settings as SettingsIcon, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button, IconButton } from '@/components/ui';
import { SourceSection, inListOrder, isSectionOpen, openSectionsItem, openSettings } from '@/features/inbox';
import { requestPollNow, requestSilence } from '@/features/messaging';
import { ringingIncidents, silencedIncidentsItem, type RingingIncident } from '@/features/ringing';
import { settingsItem, sourceStatesItem } from '@/features/sources';
import { useStorageValue } from '@/hooks/use-storage-value';
import { formatAge } from '@/utils/format-time';

export default function App() {
  const settings = useStorageValue(settingsItem);
  const states = useStorageValue(sourceStatesItem) ?? {};
  const openSections = useStorageValue(openSectionsItem) ?? {};
  const silenced = useStorageValue(silencedIncidentsItem) ?? {};
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string>();

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await requestPollNow().catch(console.error);
    setRefreshing(false);
  }, []);

  useEffect(() => void refresh(), [refresh]);

  const sources = inListOrder(settings?.sources.filter((source) => source.enabled) ?? []);
  const ringing = ringingIncidents(sources, states, silenced);
  const total = sources.reduce((sum, source) => sum + (states[source.id]?.error ? 0 : states[source.id]?.count ?? 0), 0);
  const lastChecked = Math.min(...sources.map((source) => states[source.id]?.lastChecked ?? Infinity));

  return (
    <div className="flex max-h-[600px] w-[460px] flex-col bg-canvas">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-line px-4">
        <img src="/icons/icon.svg" alt="" className="size-6" />
        <h1 className="text-sm font-semibold text-fg">Notifications</h1>
        {total > 0 && <span className="text-sm text-fg-subtle tabular-nums">{total}</span>}
        <div className="ml-auto flex items-center gap-2">
          <IconButton outlined label="Check now" onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw strokeWidth={1.75} className={refreshing ? 'animate-spin' : undefined} />
          </IconButton>
          <IconButton outlined label="Settings" onClick={() => void openSettings()}>
            <SettingsIcon strokeWidth={1.75} />
          </IconButton>
        </div>
      </header>

      {ringing.length > 0 && <RingingBanner incidents={ringing} />}

      <main className="flex-1 overflow-y-auto">
        {settings && sources.length === 0 ? (
          <EmptyState />
        ) : (
          sources.map((source) => (
            <SourceSection
              key={source.id}
              source={source}
              state={states[source.id]}
              expanded={isSectionOpen(source, openSections)}
              onError={setToast}
            />
          ))
        )}
      </main>

      {toast && (
        <div className="mx-3 mb-2 flex items-center gap-2 rounded-md border border-danger/25 bg-danger/10 px-2.5 py-1.5 text-[13px] text-fg-muted">
          <AlertCircle className="size-3.5 shrink-0 text-danger" />
          <span className="flex-1">{toast}</span>
          <IconButton label="Dismiss" onClick={() => setToast(undefined)} className="size-5 [&_svg]:size-3">
            <X />
          </IconButton>
        </div>
      )}

      {Number.isFinite(lastChecked) && (
        <footer className="flex h-10 shrink-0 items-center border-t border-line px-4 text-xs text-fg-subtle">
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
      <p className="text-sm text-fg-muted">Add a Gmail account or PagerDuty to see notifications here.</p>
      <Button variant="primary" onClick={() => void openSettings()}>
        Open settings
      </Button>
    </div>
  );
}

/** Silences the incidents listed here, not ones that trigger after the popup drew them. */
function RingingBanner({ incidents }: { incidents: RingingIncident[] }) {
  const count = incidents.length;
  const silence = () =>
    requestSilence(
      Object.entries(Object.groupBy(incidents, ({ source }) => source.id)).map(([sourceId, shown]) => ({
        sourceId,
        itemIds: (shown ?? []).map(({ item }) => item.id),
      })),
    );
  return (
    <div className="flex items-center gap-2.5 border-b border-danger/25 bg-danger/12 px-4 py-2.5">
      <BellRing className="size-4 shrink-0 animate-pulse text-danger" strokeWidth={2} />
      <span className="flex-1 text-sm text-fg">
        Ringing for {count} triggered incident{count === 1 ? '' : 's'}
      </span>
      <Button onClick={() => void silence()} className="h-7 px-2.5">
        <BellOff /> Silence
      </Button>
    </div>
  );
}
