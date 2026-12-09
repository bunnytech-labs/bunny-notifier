import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  // A stable name lets the README link to releases/latest/download/bunny-notifier-chrome.zip.
  zip: { artifactTemplate: '{{name}}-{{browser}}{{modeSuffix}}.zip' },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'Bunny Notifier',
    // runtime.getContexts (offscreen sound) needs 116, Object.groupBy 117.
    minimum_chrome_version: '117',
    description: 'Unread Gmail and open PagerDuty incidents in your toolbar, with sounds and desktop notifications',
    // unlimitedStorage: custom sound files must never crowd out the checks' state, or alerts would stop.
    permissions: ['storage', 'unlimitedStorage', 'alarms', 'notifications', 'offscreen', 'cookies', 'webRequest', 'webRequestAuthProvider'],
    host_permissions: [
      'https://mail.google.com/*',
      'https://api.pagerduty.com/*',
      'https://api.eu.pagerduty.com/*',
    ],
    action: {
      default_title: 'Bunny Notifier',
      default_icon: {
        '16': 'icons/icon-16.png',
        '32': 'icons/icon-32.png',
        '48': 'icons/icon-48.png',
        '128': 'icons/icon-128.png',
      },
    },
    icons: {
      '16': 'icons/icon-16.png',
      '32': 'icons/icon-32.png',
      '48': 'icons/icon-48.png',
      '128': 'icons/icon-128.png',
    },
  },
});
