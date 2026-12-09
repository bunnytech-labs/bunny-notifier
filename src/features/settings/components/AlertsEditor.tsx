import { Play, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button, IconButton, Select, SettingRow, Switch } from '@/components/ui';
import { SOUND_OPTIONS, isCustomSound, playSound } from '@/features/alerts/sound-player';
import type { AlertSettings, SoundId } from '@/features/sources';

const MAX_CUSTOM_SOUND_BYTES = 1_000_000;

interface RingSetting {
  value: boolean;
  onChange: (value: boolean) => void;
}

export function AlertsEditor({
  alerts,
  onChange,
  ring,
}: {
  alerts: AlertSettings;
  onChange: (alerts: AlertSettings) => void;
  /** PagerDuty only: repeat the sound while an incident is triggered. */
  ring?: RingSetting;
}) {
  const [soundError, setSoundError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const update = (patch: Partial<AlertSettings>) => onChange({ ...alerts, ...patch });

  const loadCustomSound = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('audio/') || file.size > MAX_CUSTOM_SOUND_BYTES) {
      setSoundError('Choose an audio file under 1 MB');
      return;
    }
    setSoundError(undefined);
    const reader = new FileReader();
    reader.onload = () => {
      const sound = String(reader.result);
      if (isCustomSound(sound)) update({ customSound: sound });
      else setSoundError('Choose an audio file under 1 MB');
    };
    reader.readAsDataURL(file);
  };

  const testSound = () => {
    setSoundError(undefined);
    playSound(alerts).catch(() => setSoundError('This sound could not be played'));
  };

  return (
    <>
      <SettingRow label="Desktop notification" hint="A system notification for each new item.">
        <Switch label="Desktop notification" checked={alerts.desktop} onChange={(desktop) => update({ desktop })} />
      </SettingRow>
      <SettingRow label="Keep on screen" hint="Stays until you dismiss it.">
        <Switch
          label="Keep on screen"
          checked={alerts.keepOnScreen}
          disabled={!alerts.desktop}
          onChange={(keepOnScreen) => update({ keepOnScreen })}
        />
      </SettingRow>
      {ring && (
        <SettingRow label="Ring until acknowledged" hint="Repeats the sound while an incident is triggered, until it's acknowledged, opened or silenced.">
          <Switch label="Ring until acknowledged" checked={ring.value} disabled={alerts.sound === 'none'} onChange={ring.onChange} />
        </SettingRow>
      )}
      <SettingRow label="Sound" hint={soundError ? <span className="text-danger">{soundError}</span> : undefined}>
        {alerts.sound === 'custom' && (
          <>
            <input
              ref={fileInput}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(event) => loadCustomSound(event.target.files?.[0])}
            />
            <Button onClick={() => fileInput.current?.click()}>
              <Upload /> {alerts.customSound ? 'Replace file' : 'Choose file'}
            </Button>
          </>
        )}
        <Select value={alerts.sound} onChange={(event) => update({ sound: event.target.value as SoundId })}>
          {SOUND_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <IconButton label="Play sound" onClick={testSound} disabled={alerts.sound === 'none'}>
          <Play strokeWidth={1.75} />
        </IconButton>
      </SettingRow>
      {alerts.sound !== 'none' && (
        <SettingRow label="Volume">
          <span className="w-8 text-right text-[13px] text-fg-subtle tabular-nums">{Math.round(alerts.volume * 100)}%</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={alerts.volume}
            aria-label="Volume"
            className="w-36 accent-accent"
            onChange={(event) => update({ volume: Number(event.target.value) })}
          />
        </SettingRow>
      )}
    </>
  );
}
