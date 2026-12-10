<p align="center"><img src="public/icons/icon.svg" width="96" alt="Bunny Notifier icon"></p>

<h1 align="center">Bunny Notifier</h1>

<p align="center">📬 Unread Gmail and 🚨 PagerDuty incidents, counted on your Chrome toolbar.<br>
Open this to install it, set it up, or work on it.</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/mhlfahnenknbhkhmbenlioakhpkedkhg"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/add-to-chrome-dark.png">
    <img src="docs/images/add-to-chrome-light.png" width="276" alt="Add to Chrome: free on the Chrome Web Store">
  </picture></a>
</p>

<p align="center">
  <a href="https://github.com/bunnytech-labs/bunny-notifier/releases/latest/download/bunny-notifier-chrome.zip"><b>⬇️ Download for Chrome</b></a>
  · <a href="https://github.com/bunnytech-labs/bunny-notifier/releases">Releases</a>
</p>

<img src="docs/images/screenshot-1-popup.png" alt="The Bunny Notifier popup open under its toolbar icon, listing mail from two Gmail accounts and PagerDuty incidents">

## ✨ Features

- 🔢 **Toolbar counter**: everything unread or open, red while an incident is triggered
- 📋 **One-click list**: grouped by account, collapsible, opens next to your current tab
- 👥 **Every Gmail account** you're signed in to, found automatically
- 🗂️ **Archive or mark as read** right from the list, or a whole account at once
- 🚨 **PagerDuty first**: yours or everyone's, any urgency, US or EU, always at the top
- 📢 **Rings until handled**: a triggered incident keeps ringing until it's acknowledged, opened or silenced
- ✅ **Done**: resolve an incident in PagerDuty straight from the list
- 🤫 **No stale reminders**: PagerDuty's emails about incidents already resolved stay quiet
- 🔔 **Alerts per account**: a desktop notification and a sound, even your own
- 🔒 **Private**: no servers, no tracking, see [PRIVACY.md](PRIVACY.md)

<p>
  <img src="docs/images/screenshot-2-notifications.png" width="49%" alt="Desktop notifications for a new incident and a new email">
  <img src="docs/images/screenshot-3-settings.png" width="49%" alt="The settings page">
</p>

## 📦 Install

1. [Download `bunny-notifier-chrome.zip`](https://github.com/bunnytech-labs/bunny-notifier/releases/latest/download/bunny-notifier-chrome.zip) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the `bunny-notifier-chrome` folder.
4. Pin the 🐰 from the puzzle-piece menu.

🔄 To update, unzip a new release over the same folder and click ↻ on the extension's card. Works in Chrome, Edge, Brave and Arc.

## ⚙️ Set up

- 📧 **Gmail** accounts are found on install; add more with **Find Gmail accounts** in settings.
- 🚨 **PagerDuty**: choose **Add PagerDuty** and paste a user token or REST API key. **Done** needs write access; with an account key, also enter your PagerDuty email.
- 🍎 **macOS**: allow Chrome in System Settings → Notifications.

## 💡 Good to know

- Gmail is read through your browser's Gmail session: no password is stored.
- Archive and mark as read use Gmail's own web endpoint. If Gmail asks you to confirm, open Gmail once and try again.
- Only new items alert you; old unread mail stays quiet.

## ⚠️ Disclaimer

Bunny Notifier is provided **as is, without warranty of any kind**, under the [MIT License](LICENSE). Its authors are **not responsible** for any loss or damage from using it, including alerts that are missed, late or wrong, mail it marks read or archives, or incidents it resolves.

- 🚨 **Don't rely on it alone for on-call.** It is a convenience on top of PagerDuty, not a replacement: keep PagerDuty's own push, SMS and phone notifications on.
- 🏷️ **Not affiliated** with, endorsed or sponsored by Google or PagerDuty. Gmail and Google are trademarks of Google LLC; PagerDuty is a trademark of PagerDuty, Inc.

## 🛠️ Develop

```sh
pnpm install
pnpm dev       # Chrome with hot reload
pnpm check     # typecheck, unit tests, build, end-to-end test
pnpm assets    # refresh screenshots and store images
```

Built with [WXT](https://wxt.dev), React, Tailwind and Lucide. To release: bump the version, run `pnpm check && pnpm zip`, then `gh release create vX.Y.Z .output/bunny-notifier-chrome.zip -F notes.md`. For the Chrome Web Store, follow [store/listing.md](store/listing.md).

## 📄 License

[MIT](LICENSE) © 2026 BunnyTech
