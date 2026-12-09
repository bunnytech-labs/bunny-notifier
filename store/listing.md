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
Unread Gmail and open PagerDuty incidents counted in your toolbar, with sounds and desktop notifications per account.

**Description:**

Bunny Notifier keeps your inbox and your on-call queue one glance away.

The toolbar icon counts unread Gmail and open PagerDuty incidents, and turns red while an incident is triggered. Click it for a list grouped by account; click an item to open the email thread or the incident.

GMAIL
• Watches every Google account signed in to your browser, found automatically
• Inbox, Primary tab, Important, or any label
• Uses your existing Gmail session: no password, no extra sign-in

PAGERDUTY
• Triggered and acknowledged incidents, from the US or EU region
• All incidents, or only those assigned to you
• Any urgency, or high urgency only

ALERTS, SET PER ACCOUNT
• Desktop notification, optionally kept on screen until dismissed
• Sound: chime, ding, pop, alarm, or your own audio file, with its own volume
• Only genuinely new items alert you, never old unread mail

PRIVATE
• Everything stays in your browser
• Talks only to Gmail and PagerDuty; no servers of ours, no analytics, no ads

Open source: https://github.com/bunnytech-labs/bunny-notifier

**Category:** Productivity › Communication
**Language:** English

**Images:**

| Field | File |
| --- | --- |
| Store icon, 128×128 | `public/icons/icon-128.png` |
| Screenshot 1, 1280×800 | `store/screenshot-1-popup.png` |
| Screenshot 2, 1280×800 | `store/screenshot-2-settings.png` |
| Small promo tile, 440×280 | `store/promo-small-440x280.png` |

Refresh them with `pnpm assets`.

**Homepage URL:** https://github.com/bunnytech-labs/bunny-notifier
**Support URL:** https://github.com/bunnytech-labs/bunny-notifier/issues

## Privacy practices

**Single purpose:**
Shows the number of unread Gmail messages and open PagerDuty incidents on the toolbar icon, lists them, and alerts the user to new ones.

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| `storage` | Saves the user's accounts, alert settings and the latest items so the popup and badge can show them. |
| `alarms` | Checks Gmail and PagerDuty for new items on the interval the user chooses. |
| `notifications` | Shows a desktop notification for each new email or incident, when the user turns it on. |
| `offscreen` | Plays the alert sound; Manifest V3 service workers cannot play audio. |
| Host `https://mail.google.com/*` | Reads the unread-mail feed of the Gmail accounts the user chooses to watch. |
| Host `https://api.pagerduty.com/*`, `https://api.eu.pagerduty.com/*` | Reads the user's open incidents with the API token they enter. |

**Remote code:** No, I am not using remote code.

**Data usage**, collected or used:

- Personally identifiable information: yes (sender names and email addresses shown in the list; the PagerDuty user's email with *Only incidents assigned to me*).
- Authentication information: yes (the PagerDuty API token the user enters).
- Personal communications: yes (subjects and snippets of unread email).
- All other categories: no.

Certify all three: the data is not sold to third parties, not used or transferred for purposes unrelated to the single purpose, and not used to determine creditworthiness or for lending.

**Privacy policy URL:** https://github.com/bunnytech-labs/bunny-notifier/blob/main/PRIVACY.md
