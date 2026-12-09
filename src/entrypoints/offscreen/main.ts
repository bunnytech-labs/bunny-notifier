import { browser } from 'wxt/browser';
import { isPlaySoundMessage, playSound } from '@/features/alerts';

browser.runtime.onMessage.addListener((message) => {
  if (isPlaySoundMessage(message)) void playSound(message.sound).catch(console.error);
  return false;
});
