// End-to-end check of the built extension in Chromium with Gmail and PagerDuty mocked.
import { chromium } from 'playwright';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Run after `wxt build`. Set SCREENSHOTS_DIR to keep screenshots of the popup and settings page
// (pnpm assets writes them to docs/images for the README and the Web Store images).
const extensionPath = path.resolve(import.meta.dirname, '../.output/chrome-mv3');
const shotsDir = process.env.SCREENSHOTS_DIR;
if (shotsDir) mkdirSync(shotsDir, { recursive: true });
const screenshot = (page, name, options = {}) =>
  shotsDir ? page.screenshot({ path: path.join(shotsDir, name), ...options }) : undefined;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const accounts = ['alice@example.com', 'bob@example.com'];
let mail = {
  0: [entry('m1', 'Lunch on Friday?', 'Carol Smith', '2026-12-09T09:00:00Z')],
  1: [],
};
let incidents = [incident('P1', 'acknowledged', 'Disk 80% on db-2', '2026-12-09T08:00:00Z')];
let pagerDutyAuth;

function entry(id, subject, name, issued) {
  return `<entry><title>${subject}</title><summary>Snippet for ${subject} &#39;quoted&#39; &hellip;</summary>
<link rel="alternate" href="https://mail.google.com/mail?account_id=x&amp;message_id=${id}hex&amp;view=conv" type="text/html"/>
<issued>${issued}</issued><id>${id}</id><author><name>${name}</name><email>c@example.com</email></author></entry>`;
}

function feed(index) {
  const email = accounts[index] ?? accounts[0];
  const entries = mail[index] ?? [];
  return `<?xml version="1.0" encoding="UTF-8"?><feed version="0.3" xmlns="http://purl.org/atom/ns#">
<title>Gmail - Inbox for ${email}</title><fullcount>${entries.length}</fullcount>${entries.join('')}</feed>`;
}

function incident(id, status, title, created) {
  return { id, incident_number: 100 + Number(id.slice(1)), title, status, urgency: 'high', created_at: created,
    html_url: `https://acme.pagerduty.com/incidents/${id}`, service: { summary: 'Checkout API' } };
}

const userDataDir = mkdtempSync(path.join(tmpdir(), 'notifier-e2e-'));
const context = await chromium.launchPersistentContext(userDataDir, {
  channel: 'chromium',
  headless: true,
  args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  viewport: { width: 1100, height: 900 },
  deviceScaleFactor: 2,
});

await context.route('https://mail.google.com/mail/u/*/feed/atom**', (route) => {
  const index = Number(route.request().url().match(/\/u\/(\d+)\//)[1]);
  route.fulfill({ contentType: 'application/atom+xml', body: feed(index) });
});
await context.route(/^https:\/\/mail\.google\.com\/mail\/u\/\d+\/$/, (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Gmail</h1>' }));
await context.route('https://api.pagerduty.com/incidents**', (route) => {
  pagerDutyAuth = route.request().headers()['authorization'];
  route.fulfill({ json: { incidents, total: incidents.length } });
});

let [worker] = context.serviceWorkers();
worker ??= await context.waitForEvent('serviceworker');
const extensionId = new URL(worker.url()).host;
check('service worker started', !!extensionId, extensionId);

const sw = (fn, arg) => worker.evaluate(fn, arg);
const waitFor = async (label, fn, timeout = 8000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const value = await fn().catch(() => undefined);
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for ${label}`);
};

// 1. Install detects both signed-in Gmail accounts and polls them.
const settings = await waitFor('detected accounts', async () => {
  const { settings } = await sw(() => chrome.storage.local.get('settings'));
  return settings?.sources?.length ? settings : undefined;
});
check('install detects signed-in Gmail accounts', settings.sources.length === 2,
  settings.sources.map((s) => `u/${s.accountIndex} ${s.name}`).join(', '));

const badge1 = await waitFor('badge', async () => (await sw(() => chrome.action.getBadgeText({}))) || undefined);
check('badge shows unread count', badge1 === '1', `badge "${badge1}"`);
const alarm = await sw(() => chrome.alarms.get('poll'));
check('poll alarm scheduled', alarm?.periodInMinutes === 1, JSON.stringify(alarm));

// 2. Add PagerDuty through the settings page.
const options = await context.newPage();
await options.goto(`chrome-extension://${extensionId}/options.html`);
await options.getByText('All changes saved.').waitFor();
await sw(async () => {
  const { settings } = await chrome.storage.local.get('settings');
  settings.sources[0].name = 'Alice (personal)';
  await chrome.storage.local.set({ settings });
});
await options.locator('input[value="Alice (personal)"]').waitFor({ timeout: 5000 });
check('untouched settings page picks up outside changes',
  await options.getByText('All changes saved.').isVisible());
await options.getByRole('button', { name: 'Add PagerDuty' }).click();
await options.getByPlaceholder('u+xxxxxxxxxxxxxxxx').fill('pd-test-token');
await options.getByRole('button', { name: 'Save' }).click();
await options.getByText('All changes saved.').waitFor();
const badge2 = await waitFor('badge with PagerDuty', async () => {
  const text = await sw(() => chrome.action.getBadgeText({}));
  return text === '2' ? text : undefined;
});
check('PagerDuty incidents counted after save', badge2 === '2', `badge "${badge2}"`);
check('PagerDuty called with token header', pagerDutyAuth === 'Token token=pd-test-token', pagerDutyAuth);

const testButtons = options.getByRole('button', { name: 'Test connection' });
await testButtons.first().click();
await options.getByText('alice@example.com: 1 unread').waitFor();
check('test connection reports the Gmail account', true);
await options.setViewportSize({ width: 860, height: 760 });
await options.evaluate(() => window.scrollTo(0, 0));
await screenshot(options, 'settings.png');

const soundErrors = [];
options.on('pageerror', (error) => soundErrors.push(error.message));
for (const button of await options.getByRole('button', { name: 'Play sound' }).all()) await button.click();
await options.waitForTimeout(500);
check('settings page plays each source sound', soundErrors.length === 0 && !(await options.getByText('could not be played').count()),
  soundErrors.join('; '));

// The offscreen page plays sounds sent by the background; open a copy in a tab to watch its console.
const soundPage = await context.newPage();
const offscreenErrors = [];
soundPage.on('pageerror', (error) => offscreenErrors.push(error.message));
soundPage.on('console', (message) => message.type() === 'error' && offscreenErrors.push(message.text()));
await soundPage.goto(`chrome-extension://${extensionId}/offscreen.html`);
await sw(() => chrome.runtime.sendMessage({ target: 'offscreen', type: 'play-sound', sound: { sound: 'alarm', volume: 0.5 } }).catch(() => {}));
await soundPage.waitForTimeout(500);
check('offscreen page plays sounds sent by the background', offscreenErrors.length === 0, offscreenErrors.join('; '));
await soundPage.close();

// 3. New mail and a triggered incident raise notifications, a sound and a red badge.
mail[0] = [entry('m2', 'Invoice #4411 is ready', 'Billing Team', '2026-12-09T11:00:00Z'), ...mail[0]];
mail[1] = [entry('m3', 'Deploy finished', 'CI Bot', '2026-12-09T11:05:00Z')];
incidents = [incident('P2', 'triggered', 'Checkout error rate above 5%', '2026-12-09T11:10:00Z'), ...incidents];
await sw(() => chrome.alarms.create('poll', { when: Date.now() + 100, periodInMinutes: 1 }));

const notifications = await waitFor('notifications', async () => {
  const all = await sw(() => chrome.notifications.getAll());
  return Object.keys(all).length >= 3 ? all : undefined;
});
check('desktop notifications for each new item', Object.keys(notifications).length === 3, Object.keys(notifications).join(', '));
const offscreen = await waitFor('offscreen document', async () => {
  const contexts = await sw(() => chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] }));
  return contexts.length ? contexts : undefined;
});
check('offscreen document created to play sounds', offscreen.length === 1, offscreen[0]?.documentUrl);
const badge3 = await sw(() => chrome.action.getBadgeText({}));
const color3 = await sw(() => chrome.action.getBadgeBackgroundColor({}));
check('badge counts all sources', badge3 === '5', `badge "${badge3}"`);
check('badge turns red for triggered incident', color3.join(',') === '220,38,38,255', color3.join(','));

// 4. Popup lists items per source; clicking one opens the thread.
const popup = await context.newPage();
await popup.setViewportSize({ width: 380, height: 580 });
await popup.goto(`chrome-extension://${extensionId}/popup.html`);
await popup.getByText('Invoice #4411 is ready', { exact: true }).waitFor();
const text = await popup.locator('main').innerText();
check('popup shows both Gmail accounts and PagerDuty',
  ['alice@example.com', 'bob@example.com', 'PagerDuty', 'Checkout error rate above 5%', 'Deploy finished'].every((t) => text.includes(t)));
check('popup decodes entities in snippets', text.includes("'quoted' …"));
await screenshot(popup, 'popup.png');

const [opened] = await Promise.all([
  context.waitForEvent('page'),
  popup.getByText('Invoice #4411 is ready', { exact: true }).click(),
]);
await opened.waitForLoadState().catch(() => {});
// Extension-created tabs skip Playwright routing, so real Gmail redirects to sign-in; the redirect keeps the target.
const landed = new URL(opened.url());
const target = landed.host === 'mail.google.com' ? `${landed.origin}${landed.pathname}` : landed.searchParams.get('continue');
check('clicking an email opens its thread', target === 'https://mail.google.com/mail/u/0/' && landed.hash === '#inbox/m2hex', `${target}${landed.hash}`);

// 5. A signed-out account shows an error without breaking the others.
await context.unroute('https://mail.google.com/mail/u/*/feed/atom**');
await context.route('https://mail.google.com/mail/u/*/feed/atom**', (route) => {
  const index = Number(route.request().url().match(/\/u\/(\d+)\//)[1]);
  return index === 1 ? route.fulfill({ status: 401, body: 'Unauthorized' }) : route.fulfill({ contentType: 'application/atom+xml', body: feed(index) });
});
const errorPopup = await context.newPage();
await errorPopup.setViewportSize({ width: 380, height: 580 });
await errorPopup.goto(`chrome-extension://${extensionId}/popup.html`);
await errorPopup.getByText('Not signed in to this Gmail account').waitFor();
check('signed-out account shows a sign-in notice', true);
const badge4 = await sw(() => chrome.action.getBadgeText({}));
check('badge drops only the failing account', badge4 === '4', `badge "${badge4}"`);
await screenshot(errorPopup, 'popup-signed-out.png');

await context.close();
rmSync(userDataDir, { recursive: true, force: true });
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
