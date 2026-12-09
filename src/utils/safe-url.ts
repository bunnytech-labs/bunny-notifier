/** The only sites the extension opens: Gmail, and PagerDuty's app on any account subdomain. */
const ALLOWED_HOSTS = [/^mail\.google\.com$/, /^(?:[a-z0-9-]+\.)*pagerduty\.com$/];

/** Only https pages of Gmail and PagerDuty are opened, whatever a feed or API answers. */
export function isAllowedUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const { protocol, hostname, username, password, port } = new URL(url);
    return protocol === 'https:' && !username && !password && !port && ALLOWED_HOSTS.some((host) => host.test(hostname));
  } catch {
    return false;
  }
}
