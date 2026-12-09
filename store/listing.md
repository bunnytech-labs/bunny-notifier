# Chrome Web Store listing

The text, answers and images to paste into the Chrome Web Store Developer Dashboard for Bunny Notifier.
Open this when publishing the extension to the store for the first time, or when updating its listing.

## Publish

1. Run `pnpm check`, then `pnpm zip`; upload `.output/bunny-notifier-chrome.zip` as a **new item** in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole). The first upload has to be manual: it creates the item and its extension ID.
2. Fill in the tabs below, submit for review, and once it is live put the store link in the README's download line.
3. For later versions, run `pnpm wxt submit init` once to store the API keys in `.env.submit` (git-ignored), then `pnpm submit:chrome`.

## Store listing

**Name:** Bunny Notifier

**Summary** (132 characters max):
📬 Unread Gmail and 🚨 PagerDuty incidents on your toolbar, with alerts, sounds and one-click archive.

**Description:**

🐰 Bunny Notifier keeps your inbox and on-call queue one glance away.

🔢 A live counter on the toolbar, red while an incident is triggered
📋 One click for the list, grouped by account
👥 Every Gmail account you're signed in to, found automatically
🗂️ Archive or mark as read from the list, or a whole account at once
🚨 PagerDuty incidents: yours or everyone's, any urgency, US or EU
📢 Triggered incidents ring until they're acknowledged, opened or silenced
✅ Mark an incident Done (resolved) right from the list
🤫 PagerDuty's reminders about resolved incidents stay quiet
🔔 A desktop notification and a sound per account, even your own sound
🔒 Private: talks only to Gmail and PagerDuty, no tracking

Open source (MIT): https://github.com/bunnytech-labs/bunny-notifier

⚠️ Provided as is, without warranty: keep PagerDuty's own notifications on, and don't rely on this extension alone for on-call. Not affiliated with Google or PagerDuty.

**Category:** Productivity › Communication
**Language:** English

**Images:**

| Field | File |
| --- | --- |
| Store icon, 128×128 | `public/icons/icon-128.png` |
| Screenshot 1, 1280×800 | `store/screenshot-1-popup.png` |
| Screenshot 2, 1280×800 | `store/screenshot-2-notifications.png` |
| Screenshot 3, 1280×800 | `store/screenshot-3-settings.png` |
| Small promo tile, 440×280 | `store/promo-small-440x280.png` |

Refresh them with `pnpm assets`.

**Homepage URL:** https://github.com/bunnytech-labs/bunny-notifier
**Support URL:** https://github.com/bunnytech-labs/bunny-notifier/issues

## Privacy practices

**Single purpose:**
Shows the number of unread Gmail messages and open PagerDuty incidents on the toolbar icon, lists them, alerts the user to new ones (ringing until a triggered incident is handled), lets the user archive or mark email read, and resolve incidents. PagerDuty's reminder emails about incidents that are all resolved are marked read so they don't alert.

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| `storage` | Saves the user's accounts, alert settings and the latest items so the popup and badge can show them. |
| `unlimitedStorage` | Custom alert sounds are audio files kept in extension storage; without it, a few of them could fill the 10 MB quota and stop the latest items from being saved, which would silence alerts. |
| `alarms` | Checks Gmail and PagerDuty for new items on the interval the user chooses. |
| `notifications` | Shows a desktop notification for each new email or incident, when the user turns it on. |
| `offscreen` | Plays the alert sound; Manifest V3 service workers cannot play audio. |
| `cookies` | Reads Gmail's action cookie (`GMAIL_AT`), which Gmail requires to archive or mark mail read: when the user clicks Archive or Mark as read, and when a PagerDuty reminder email is marked read because all its incidents are resolved. |
| `webRequest`, `webRequestAuthProvider` | Cancels the password prompt Gmail's feed would trigger for a signed-out account; applies only to the extension's own requests. |
| Host `https://mail.google.com/*` | Reads the unread-mail feed of the Gmail accounts the user chooses to watch, archives or marks mail read when the user clicks to, and reads PagerDuty's reminder emails to mark them read once their incidents are resolved. |
| Host `https://api.pagerduty.com/*`, `https://api.eu.pagerduty.com/*` | Reads the user's open incidents with the API token they enter, looks up the incidents named in PagerDuty's reminder emails, and resolves one when the user clicks Done. |

**Remote code:** No, I am not using remote code.

**Data usage**, collected or used:

- Personally identifiable information: yes (sender names and email addresses shown in the list; the PagerDuty user's email with *Only incidents assigned to me* or *Done*).
- Authentication information: yes (the PagerDuty API token the user enters; Gmail's action cookie `GMAIL_AT`, read only to send it back to Gmail when changing mail).
- Personal communications: yes (subjects and snippets of unread email; the text of PagerDuty's reminder emails, to read their incident numbers).
- All other categories: no.

Certify all three: the data is not sold to third parties, not used or transferred for purposes unrelated to the single purpose, and not used to determine creditworthiness or for lending.

**Privacy policy URL:** https://github.com/bunnytech-labs/bunny-notifier/blob/main/PRIVACY.md
