# Bunny Notifier

A Chrome extension that shows unread Gmail and open PagerDuty incidents in the toolbar, built with [WXT](https://wxt.dev), React, Tailwind and Lucide like Bunny Inspector.
Open this to install it, learn how Gmail, PagerDuty and alerts behave, or to work on the code.

- **Toolbar counter**: the badge shows the total across all accounts. It turns red while a PagerDuty incident is triggered, and shows `!` when every account fails.
- **List on click**: the popup groups items by account. Click an email to open its thread, or an incident to open it in PagerDuty.
- **Several Gmail accounts**: every account signed in to the browser (`mail.google.com/mail/u/0`, `u/1`, …) can be watched, each with its own folder: Inbox, Primary tab, Important or a label.
- **PagerDuty**: triggered (and optionally acknowledged) incidents, filtered to your own or high urgency if you like, from the US or EU region. Several PagerDuty accounts work too.
- **Alerts per account**: a desktop notification (optionally kept on screen until dismissed) and a sound: built-in chime, ding, pop or alarm, or your own audio file, with its own volume.

## Install

```sh
pnpm install
pnpm build
```

Then open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select `.output/chrome-mv3`.

On first install the extension finds the Gmail accounts signed in to the browser and starts watching them. Open the settings page (gear icon in the popup) to add more accounts, PagerDuty, or change alerts.

On macOS, Chrome itself needs permission to show notifications: System Settings → Notifications → Google Chrome.

## Gmail

Gmail is read from the Atom feed, `https://mail.google.com/mail/u/N/feed/atom`, using the browser's Gmail session: no password or OAuth is stored. The account number N is the order in which you signed in to Google in this browser; **Find Gmail accounts** fills them in. If you sign out of one account the numbers of the later ones can shift; run **Find Gmail accounts** again.

The feed lists the 20 newest unread conversations; the count is the full unread total.

## PagerDuty

Create a token in PagerDuty: a **user token** (My Profile → User Settings → Create API User Token) or an account **REST API key**. *Only incidents assigned to me* needs a user token. The token is kept in the extension's local storage.

## Alerts

An alert fires only for items newer than anything already seen, so older unread mail that moves into the feed, and the first check after install, stay quiet. More than three new items from one account become a single summary notification. Sounds play through an offscreen document, since Manifest V3 service workers cannot play audio.

## Develop

```sh
pnpm dev          # Chrome with the extension and hot reload
pnpm typecheck
pnpm test         # unit tests (Vitest, WXT fake browser)
pnpm test:e2e     # builds, loads the extension in Chromium with Gmail and PagerDuty mocked
pnpm check        # all of the above
pnpm zip          # package for the Chrome Web Store
```

`pnpm test:e2e` needs Playwright's Chromium: `pnpm exec playwright install chromium`. Set `SCREENSHOTS_DIR` to keep screenshots of the popup and settings page.

## Layout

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
e2e/smoke.mjs            end-to-end check in Chromium
```
