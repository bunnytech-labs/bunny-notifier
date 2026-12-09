import { browser } from 'wxt/browser';
import { isOffscreenMessage, playSound, playSoundToEnd } from '@/features/alerts';
import { isFromOwnPage } from '@/features/messaging';
import type { SoundSettings } from '@/features/sources';

const PAUSE_BETWEEN_RINGS_MS = 1200;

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
  showState();
}

async function loop(current: { sound: SoundSettings }): Promise<void> {
  while (ring === current) {
    await playSoundToEnd(current.sound).catch(console.error);
    await new Promise((resolve) => setTimeout(resolve, PAUSE_BETWEEN_RINGS_MS));
  }
}

/** The page title says whether it is ringing, which helps when debugging and in tests. */
function showState(): void {
  document.title = ring ? 'Bunny Notifier: ringing' : 'Bunny Notifier sounds';
}
