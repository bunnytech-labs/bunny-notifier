# Bunny Notifier privacy policy

What data the Bunny Notifier browser extension reads, where it keeps it, and where it sends it.
Open this before installing, or when filling in a store's privacy questions; it is the extension's published privacy policy.

Effective 9 December 2026; updated the same day for archive and mark as read, for resolving incidents, to say exactly when reminder emails are read and marked read, and that every signed-in Gmail account is watched from install.

## What it reads

- **Gmail:** for each Gmail account it watches, the unread count and, for the newest unread conversations, the sender's name and address, the subject, a short snippet and the time; for PagerDuty's reminder emails only, also the email's text and links. On install it watches every Gmail account signed in to the browser; turn any of them off or remove it in the settings page. It reads them from Gmail's feed using the session you are already signed in with, and never sees your Google password. It changes mail when you click **Archive**, **Mark as read** or **Mark all as read**, and on its own in one case: it marks a PagerDuty reminder email read once every incident in it is resolved (see below). For both it reads Gmail's action cookie (`GMAIL_AT`) for that account. It never sends or deletes mail.
- **PagerDuty:** the API token you enter, and for open incidents their title, number, status, urgency, service, time and link. With *Only incidents assigned to me* or **Done**, also the name and email address of the token's owner; with an account API key, the PagerDuty email you enter for **Done**. It changes an incident only when you click **Done**, which marks it resolved. When PagerDuty emails you a reminder, it reads that email's text from Gmail and looks up the incidents it names, with the token of your PagerDuty account in that region, to see whether they are already resolved. Only when every one is resolved in that account, and the email names each by its title, does it hide the email and mark it read; anything it can't be sure of still alerts. That text is read in your browser and not kept.

## Where it keeps it

Everything stays in your browser's extension storage on your device: your settings (including PagerDuty tokens and any custom sound file) and the latest items from each account. Nothing is synced to other devices.

## Where it sends it

The extension only contacts:

- `mail.google.com`, to fetch the Gmail feeds of the accounts you watch;
- `api.pagerduty.com` or `api.eu.pagerduty.com`, to fetch your incidents, check the incidents named in PagerDuty's reminder emails, and resolve an incident when you click **Done**, all with your token.

It has no servers of its own, uses no analytics or tracking, shows no ads, and does not sell or share any data. No data is used for anything other than showing your notifications.

## Removing your data

Remove an account in the settings page to delete its settings and items, or uninstall the extension to delete everything it stored.

## Contact

Questions or concerns: open an issue at <https://github.com/bunnytech-labs/bunny-notifier/issues>.
