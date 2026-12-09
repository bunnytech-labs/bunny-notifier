import type { BuiltInSound, SoundId, SoundSettings } from '../sources/sources.types';

interface Note {
  frequency: number;
  start: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
}

const BUILT_IN_SOUNDS: Record<BuiltInSound, Note[]> = {
  chime: [
    { frequency: 880, start: 0, duration: 0.35 },
    { frequency: 1318.5, start: 0.12, duration: 0.6 },
  ],
  ding: [
    { frequency: 1568, start: 0, duration: 1 },
    { frequency: 3136, start: 0, duration: 0.4, gain: 0.2 },
  ],
  pop: [{ frequency: 520, start: 0, duration: 0.1, type: 'triangle' }],
  alarm: [0, 0.22, 0.44, 0.9, 1.12, 1.34].map((start) => ({
    frequency: 988,
    start,
    duration: 0.16,
    type: 'square' as const,
    gain: 0.35,
  })),
};

export const SOUND_OPTIONS: { value: SoundId; label: string }[] = [
  { value: 'none', label: 'No sound' },
  { value: 'chime', label: 'Chime' },
  { value: 'ding', label: 'Ding' },
  { value: 'pop', label: 'Pop' },
  { value: 'alarm', label: 'Alarm (urgent)' },
  { value: 'custom', label: 'Custom file…' },
];

/** Plays a sound in a page with DOM audio: the options page or the offscreen document. */
export async function playSound(settings: SoundSettings): Promise<void> {
  await startSound(settings);
}

/** Plays a sound and resolves once it has finished, so repeats never overlap. */
export async function playSoundToEnd(settings: SoundSettings): Promise<void> {
  const ended = await startSound(settings);
  await ended;
}

/** Starts a sound; the returned promise settles when it ends. */
async function startSound({ sound, customSound, volume }: SoundSettings): Promise<Promise<void>> {
  if (sound === 'none' || (sound === 'custom' && !customSound)) return Promise.resolve();
  return sound === 'custom' ? playFile(customSound!, volume) : playNotes(BUILT_IN_SOUNDS[sound], volume);
}

async function playFile(src: string, volume: number): Promise<Promise<void>> {
  const audio = new Audio(src);
  audio.volume = clampVolume(volume);
  const ended = new Promise<void>((resolve) => {
    audio.addEventListener('ended', () => resolve(), { once: true });
    audio.addEventListener('error', () => resolve(), { once: true });
  });
  await audio.play();
  return ended;
}

async function playNotes(notes: Note[], volume: number): Promise<Promise<void>> {
  const context = new AudioContext();
  await context.resume();
  const master = context.createGain();
  master.gain.value = clampVolume(volume);
  master.connect(context.destination);

  for (const note of notes) playNote(context, master, note);

  const endsAt = Math.max(...notes.map((note) => note.start + note.duration));
  return new Promise((resolve) =>
    setTimeout(() => {
      void context.close();
      resolve();
    }, (endsAt + 0.3) * 1000),
  );
}

function playNote(context: AudioContext, output: AudioNode, note: Note): void {
  const startAt = context.currentTime + note.start;
  const endAt = startAt + note.duration;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();

  oscillator.type = note.type ?? 'sine';
  oscillator.frequency.value = note.frequency;
  envelope.gain.setValueAtTime(0.0001, startAt);
  envelope.gain.linearRampToValueAtTime(note.gain ?? 1, startAt + 0.01);
  envelope.gain.exponentialRampToValueAtTime(0.0001, endAt);

  oscillator.connect(envelope).connect(output);
  oscillator.start(startAt);
  oscillator.stop(endAt + 0.05);
}

function clampVolume(volume: number): number {
  return Math.min(1, Math.max(0, volume));
}
