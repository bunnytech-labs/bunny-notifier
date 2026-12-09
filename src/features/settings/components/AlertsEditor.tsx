import { Play } from 'lucide-react';
import { useState } from 'react';
import { Button, Field, Select, Toggle } from '@/components/ui';
import { SOUND_OPTIONS, playSound } from '@/features/alerts/sound-player';
import type { AlertSettings, SoundId } from '@/features/sources';

const MAX_CUSTOM_SOUND_BYTES = 1_000_000;

export function AlertsEditor({ alerts, onChange }: { alerts: AlertSettings; onChange: (alerts: AlertSettings) => void }) {
  const [soundError, setSoundError] = useState<string>();
  const update = (patch: Partial<AlertSettings>) => onChange({ ...alerts, ...patch });

  const loadCustomSound = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_CUSTOM_SOUND_BYTES) {
      setSoundError('Choose an audio file under 1 MB');
      return;
    }
    setSoundError(undefined);
    const reader = new FileReader();
    reader.onload = () => update({ customSound: String(reader.result) });
    reader.readAsDataURL(file);
  };

  const testSound = () => {
    setSoundError(undefined);
    playSound(alerts).catch(() => setSoundError('This sound could not be played'));
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-3">
        <Toggle label="Desktop notification" checked={alerts.desktop} onChange={(desktop) => update({ desktop })} />
        <Toggle
          label="Keep on screen until dismissed"
          checked={alerts.keepOnScreen}
          disabled={!alerts.desktop}
          onChange={(keepOnScreen) => update({ keepOnScreen })}
        />
      </div>

      <div className="flex flex-col gap-3">
        <Field label="Sound">
          <div className="flex gap-2">
            <Select value={alerts.sound} onChange={(event) => update({ sound: event.target.value as SoundId })}>
              {SOUND_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Button onClick={testSound} disabled={alerts.sound === 'none'} aria-label="Play sound" title="Play sound">
              <Play className="size-3.5" />
            </Button>
          </div>
        </Field>

        {alerts.sound === 'custom' && (
          <Field label="Sound file" hint={alerts.customSound ? 'A file is loaded; choose another to replace it.' : 'MP3, WAV or OGG, under 1 MB.'}>
            <input
              type="file"
              accept="audio/*"
              className="text-xs text-white/60 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-white/80"
              onChange={(event) => loadCustomSound(event.target.files?.[0])}
            />
          </Field>
        )}

        {alerts.sound !== 'none' && (
          <Field label={`Volume ${Math.round(alerts.volume * 100)}%`}>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={alerts.volume}
              className="accent-blue-500"
              onChange={(event) => update({ volume: Number(event.target.value) })}
            />
          </Field>
        )}

        {soundError && <p className="text-xs text-red-300">{soundError}</p>}
      </div>
    </div>
  );
}
