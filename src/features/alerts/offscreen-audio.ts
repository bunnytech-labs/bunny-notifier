import { browser } from 'wxt/browser';
import type { SoundSettings } from '../sources/sources.types';

const OFFSCREEN_PATH = '/offscreen.html';

export type OffscreenMessage =
  | { target: 'offscreen'; type: 'play-sound'; sound: SoundSettings }
  | { target: 'offscreen'; type: 'start-ringing'; sound: SoundSettings }
  | { target: 'offscreen'; type: 'stop-ringing' };

export function isOffscreenMessage(message: unknown): message is OffscreenMessage {
  return (message as Partial<OffscreenMessage> | undefined)?.target === 'offscreen';
}

let creatingDocument: Promise<void> | undefined;

/** Service workers cannot play audio, so the background hands sounds to an offscreen page. */
export async function playSoundOffscreen(sound: SoundSettings): Promise<void> {
  if (sound.sound === 'none') return;
  await ensureOffscreenDocument();
  await send({ target: 'offscreen', type: 'play-sound', sound });
}

/** Repeats the sound until stopRingingOffscreen; repeating again just switches the sound. */
export async function startRingingOffscreen(sound: SoundSettings): Promise<void> {
  if (sound.sound === 'none') return stopRingingOffscreen();
  await ensureOffscreenDocument();
  await send({ target: 'offscreen', type: 'start-ringing', sound });
}

export async function stopRingingOffscreen(): Promise<void> {
  if (await hasOffscreenDocument()) await send({ target: 'offscreen', type: 'stop-ringing' });
}

async function send(message: OffscreenMessage): Promise<void> {
  await browser.runtime.sendMessage(message).catch(() => undefined);
}

async function hasOffscreenDocument(): Promise<boolean> {
  const contexts = await browser.runtime.getContexts({
    contextTypes: [browser.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [browser.runtime.getURL(OFFSCREEN_PATH)],
  });
  return contexts.length > 0;
}

/** One check-and-create at a time: two callers racing would both create, and Chrome rejects the second. */
function ensureOffscreenDocument(): Promise<void> {
  creatingDocument ??= createOffscreenDocument().finally(() => (creatingDocument = undefined));
  return creatingDocument;
}

async function createOffscreenDocument(): Promise<void> {
  if (await hasOffscreenDocument()) return;
  await browser.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: [browser.offscreen.Reason.AUDIO_PLAYBACK],
    justification: 'Play notification sounds for new mail and incidents',
  });
}
