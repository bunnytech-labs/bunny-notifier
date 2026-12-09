import { Bell, RefreshCw, Settings as SettingsIcon } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button, IconButton } from '@/components/ui';
import { SourceSection, openSettings } from '@/features/inbox';
import { requestPollNow } from '@/features/messaging';
import { settingsItem, sourceStatesItem } from '@/features/sources';
import { useStorageValue } from '@/hooks/use-storage-value';
import { formatAge } from '@/utils/format-time';

export default function App() {
  const settings = useStorageValue(settingsItem);
  const states = useStorageValue(sourceStatesItem) ?? {};
  const [refreshing, setRefreshing] = useState(false);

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
    <div className="flex max-h-[580px] w-[380px] flex-col">
      <header className="flex items-center gap-2 border-b border-white/8 px-4 py-2.5">
        <Bell className="size-4 text-blue-400" />
        <h1 className="text-sm font-semibold">Notifications</h1>
        {total > 0 && <span className="text-sm text-white/40">{total}</span>}
        <div className="ml-auto flex items-center">
          <IconButton label="Check now" onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw className={`size-4 ${refreshing ? 'animate-spin' : ''}`} />
          </IconButton>
          <IconButton label="Settings" onClick={() => void openSettings()}>
            <SettingsIcon className="size-4" />
          </IconButton>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        {settings && sources.length === 0 ? (
          <EmptyState />
        ) : (
          sources.map((source) => <SourceSection key={source.id} source={source} state={states[source.id]} />)
        )}
      </main>

      {Number.isFinite(lastChecked) && (
        <footer className="border-t border-white/8 px-4 py-1.5 text-[11px] text-white/35">
          Checked {formatAge(lastChecked) === 'now' ? 'just now' : `${formatAge(lastChecked)} ago`}
        </footer>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-3 px-8 py-10 text-center">
      <p className="text-sm text-white/60">Add a Gmail account or PagerDuty to see notifications here.</p>
      <Button variant="primary" onClick={() => void openSettings()}>
        Open settings
      </Button>
    </div>
  );
}
