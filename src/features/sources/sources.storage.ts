import { storage } from '#imports';
import type { Settings, SourceState } from './sources.types';

export const DEFAULT_SETTINGS: Settings = { pollMinutes: 1, sources: [] };

export const settingsItem = storage.defineItem<Settings>('local:settings', {
  fallback: DEFAULT_SETTINGS,
});

export const sourceStatesItem = storage.defineItem<Record<string, SourceState>>('local:sourceStates', {
  fallback: {},
});
