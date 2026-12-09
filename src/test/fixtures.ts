import type { PagerDutyIncident } from '@/features/pagerduty';

export function gmailFeedXml(email: string, entries: string[], fullCount = entries.length): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed version="0.3" xmlns="http://purl.org/atom/ns#">
<title>Gmail - Inbox for ${email}</title>
<tagline>New messages in your Gmail Inbox</tagline>
<fullcount>${fullCount}</fullcount>
<link rel="alternate" href="https://mail.google.com/mail" type="text/html" />
<modified>2026-12-09T10:00:00Z</modified>
${entries.join('\n')}
</feed>`;
}

export function gmailEntryXml({
  id,
  subject,
  issued,
  messageId = 'abc123',
  summary = 'Let&#39;s meet &amp; talk',
  from = { name: 'Jane Doe', email: 'jane@example.com' },
}: {
  id: string;
  subject: string;
  issued: string;
  messageId?: string;
  summary?: string;
  from?: { name: string; email: string };
}) {
  return `<entry>
<title>${subject}</title>
<summary>${summary}</summary>
<link rel="alternate" href="https://mail.google.com/mail?account_id=me@example.com&amp;message_id=${messageId}&amp;view=conv&amp;extsrc=atom" type="text/html" />
<modified>${issued}</modified>
<issued>${issued}</issued>
<id>${id}</id>
<author><name>${from.name}</name><email>${from.email}</email></author>
</entry>`;
}

export function incident(overrides: Partial<PagerDutyIncident> = {}): PagerDutyIncident {
  return {
    id: 'PINC1',
    incident_number: 1234,
    title: 'Database CPU at 95%',
    status: 'triggered',
    urgency: 'high',
    html_url: 'https://acme.pagerduty.com/incidents/PINC1',
    created_at: '2026-12-09T09:30:00Z',
    service: { summary: 'Billing API' },
    ...overrides,
  };
}
