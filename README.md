# Bunny Notifier

A Chrome extension that counts unread Gmail and open PagerDuty incidents on its toolbar icon, lists them in one click, and alerts you with a sound or desktop notification.
Open this to install it, set it up, learn how it behaves, or to work on the code.

**[⬇ Download for Chrome](https://github.com/bunnytech-labs/bunny-notifier/releases/latest/download/bunny-notifier-chrome.zip)** · [All releases](https://github.com/bunnytech-labs/bunny-notifier/releases) · Chrome Web Store: coming soon

<p>
  <img src="docs/images/popup.png" alt="The popup listing unread mail from two Gmail accounts and open PagerDuty incidents" width="300">
  &nbsp;
  <img src="docs/images/settings.png" alt="The settings page with Gmail accounts, alerts and PagerDuty" width="460">
</p>

## Features

- **Toolbar counter.** The badge shows the total across all accounts. It turns red while a PagerDuty incident is triggered, and shows `!` when every account fails.
- **One-click list.** The popup groups items by account. Click an email to open its thread in Gmail, or an incident to open it in PagerDuty.
- **Several Gmail accounts.** Every Google account signed in to the browser can be watched, each on its own folder: Inbox, Primary tab, Important or a label.
- **PagerDuty.** Triggered and, if you like, acknowledged incidents; all of them or only yours; any or high urgency; US or EU region. Several PagerDuty accounts work too.
- **Alerts per account.** A desktop notification, optionally kept on screen until dismissed, and a sound: chime, ding, pop, alarm, or your own audio file, at its own volume.
- **Private.** No sign-in to this extension, no servers of ours, no analytics. See [PRIVACY.md](PRIVACY.md).

## Install in Chrome

1. [Download `bunny-notifier-chrome.zip`](https://github.com/bunnytech-labs/bunny-notifier/releases/latest/download/bunny-notifier-chrome.zip) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped `bunny-notifier-chrome` folder.
4. Pin the bell from the puzzle-piece menu so the counter stays visible.

To update, unzip a newer release over the same folder and click the reload arrow on the extension's card. It works in any Chromium browser: Chrome, Edge, Brave, Arc.

To build it yourself instead: `pnpm install && pnpm build`, then load `.output/chrome-mv3` the same way.

## Set up

- **Gmail.** On first install the extension finds the Gmail accounts signed in to the browser and starts watching them. Add more later with **Find Gmail accounts** in the settings page (gear icon in the popup).
- **PagerDuty.** Choose **Add PagerDuty** and paste a token: a **user token** (PagerDuty → My Profile → User Settings → Create API User Token) or an account **REST API key**. *Only incidents assigned to me* needs a user token.
- **Alerts.** Each account card has its own notification and sound settings, with a play button to try the sound. **Test connection** checks an account right away.
- **macOS.** Chrome itself needs permission to show notifications: System Settings → Notifications → Google Chrome.

## How it works

- **Gmail** is read from its Atom feed, `https://mail.google.com/mail/u/N/feed/atom`, using the browser's existing Gmail session; no password or OAuth token is stored. N is the order in which you signed in to Google in this browser. Signing out of one account can shift the later numbers: run **Find Gmail accounts** again. The feed lists the 20 newest unread conversations; the counter shows the full unread total.
- **PagerDuty** is read from the REST API (`GET /incidents`) with your token, which is kept in the extension's local storage.
- **Checks** run every minute by default (30 seconds to 15 minutes in settings), and whenever you open the popup.
- **Alerts** fire only for items newer than anything already seen, so the first check after install and older unread mail that moves into the feed stay quiet. More than three new items from one account become one summary notification. Sounds play through an offscreen document, since Manifest V3 service workers cannot play audio.

## Develop

Built with [WXT](https://wxt.dev), React 19, TypeScript, Tailwind CSS 4 and Lucide, like Bunny Inspector.

```sh
pnpm install
pnpm dev          # Chrome with the extension and hot reload
pnpm check        # typecheck, unit tests, build and the end-to-end test
pnpm test         # unit tests only (Vitest with WXT's fake browser)
pnpm test:e2e     # builds, then loads the extension in Chromium with Gmail and PagerDuty mocked
pnpm assets       # refreshes docs/images and the Web Store images in store/
```

The end-to-end test and `pnpm assets` need Playwright's Chromium: `pnpm exec playwright install chromium`.

```
src/
  entrypoints/
    background.ts        polling alarm, install-time account detection, messages
    popup/               the list shown from the toolbar
    options/             settings page
    offscreen/           plays sounds for the background
  features/
    sources/             account types, defaults, storage
    gmail/               Atom feed fetch and parsing, account detection
    pagerduty/           incidents API
    polling/             checks every account, finds new items
    badge/               toolbar counter
    alerts/              desktop notifications and sounds
    inbox/               popup list components
    settings/            settings page components
e2e/smoke.mjs            end-to-end test in Chromium
scripts/store-assets.mjs Web Store images from the screenshots
store/                   Web Store listing text and images
```

## Release

1. Bump `version` in `package.json` and commit.
2. Run `pnpm check`, then `pnpm zip`, which writes `.output/bunny-notifier-chrome.zip`.
3. Tag and publish with notes written from the commits since the last tag, grouped by kind: `gh release create vX.Y.Z .output/bunny-notifier-chrome.zip -F notes.md`. The zip keeps its name, so the download link above always points to the newest release.
4. For the Chrome Web Store, follow [store/listing.md](store/listing.md).
