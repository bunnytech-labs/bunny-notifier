import { browser } from 'wxt/browser';
import { isOffscreenMessage, playSound, playSoundToEnd, stopSounds } from '@/features/alerts';
import { isFromOwnPage } from '@/features/messaging';
import type { SoundSettings } from '@/features/sources';

const PAUSE_BETWEEN_RINGS_MS = 1200;
/** A sound that never says it ended (audio held back by the browser) must not stall the ring for good. */
const LONGEST_SOUND_MS = 20_000;

/** The ring in progress; replacing or clearing it ends the previous loop. */
let ring: { sound: SoundSettings } | undefined;

browser.runtime.onMessage.addListener((message, sender) => {
  if (!isFromOwnPage(sender) || !isOffscreenMessage(message)) return false;
  if (message.type === 'play-sound') void playSound(message.sound).catch(console.error);
  if (message.type === 'start-ringing') startRinging(message.sound);
  if (message.type === 'stop-ringing') stopRinging();
  return false;
});

function startRinging(sound: SoundSettings): void {
  if (ring) {
    ring.sound = sound;
    return;
  }
  const current = { sound };
  ring = current;
  showState();
  void loop(current);
}

function stopRinging(): void {
  ring = undefined;
  stopSounds();
  showState();
}

async function loop(current: { sound: SoundSettings }): Promise<void> {
  while (ring === current) {
    await Promise.race([playSoundToEnd(current.sound).catch(console.error), wait(LONGEST_SOUND_MS)]);
    await wait(PAUSE_BETWEEN_RINGS_MS);
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** The page title says whether it is ringing, which helps when debugging and in tests. */
function showState(): void {
  document.title = ring ? 'Bunny Notifier: ringing' : 'Bunny Notifier sounds';
}
