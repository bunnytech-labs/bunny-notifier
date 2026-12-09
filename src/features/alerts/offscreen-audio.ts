import { browser } from 'wxt/browser';
import type { SoundSettings } from '../sources/sources.types';

const OFFSCREEN_PATH = '/offscreen.html';

export interface PlaySoundMessage {
  target: 'offscreen';
  type: 'play-sound';
  sound: SoundSettings;
}

export function isPlaySoundMessage(message: unknown): message is PlaySoundMessage {
  const candidate = message as Partial<PlaySoundMessage> | undefined;
  return candidate?.target === 'offscreen' && candidate.type === 'play-sound';
}

let creatingDocument: Promise<void> | undefined;

/** Service workers cannot play audio, so the background hands sounds to an offscreen page. */
export async function playSoundOffscreen(sound: SoundSettings): Promise<void> {
  if (sound.sound === 'none') return;
  await ensureOffscreenDocument();
  const message: PlaySoundMessage = { target: 'offscreen', type: 'play-sound', sound };
  await browser.runtime.sendMessage(message).catch(() => undefined);
}

async function ensureOffscreenDocument(): Promise<void> {
  const contexts = await browser.runtime.getContexts({
    contextTypes: [browser.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [browser.runtime.getURL(OFFSCREEN_PATH)],
  });
  if (contexts.length > 0) return;

  creatingDocument ??= browser.offscreen
    .createDocument({
      url: OFFSCREEN_PATH,
      reasons: [browser.offscreen.Reason.AUDIO_PLAYBACK],
      justification: 'Play notification sounds for new mail and incidents',
    })
    .finally(() => (creatingDocument = undefined));
  await creatingDocument;
}
