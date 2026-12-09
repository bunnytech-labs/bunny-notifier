import { useCallback, useEffect, useRef, useState } from 'react';
import { settingsItem, type Settings, type Source } from '@/features/sources';
import { useStorageValue } from '@/hooks/use-storage-value';
import { deepEqual } from '@/utils/deep-equal';

/** Edits stay local until saved; saved changes from elsewhere replace an untouched draft. */
export function useSettingsDraft() {
  const saved = useStorageValue(settingsItem);
  const lastSaved = useRef<Settings>(undefined);
  const [draft, setDraft] = useState<Settings>();

  useEffect(() => {
    if (!saved) return;
    const previous = lastSaved.current;
    lastSaved.current = saved;
    setDraft((current) => (!current || deepEqual(current, previous) ? saved : current));
  }, [saved]);

  const updateSettings = useCallback((update: (settings: Settings) => Settings) => {
    setDraft((current) => current && update(current));
  }, []);

  const updateSource = useCallback(
    (next: Source) => updateSettings((settings) => ({
      ...settings,
      sources: settings.sources.map((source) => (source.id === next.id ? next : source)),
    })),
    [updateSettings],
  );

  return {
    draft,
    dirty: !!saved && !!draft && !deepEqual(saved, draft),
    updateSettings,
    updateSource,
    save: () => draft && settingsItem.setValue(draft),
    discard: () => saved && setDraft(saved),
  };
}
