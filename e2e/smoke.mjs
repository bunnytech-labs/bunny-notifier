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
const screenshot = (target, name, options = {}) =>
  shotsDir ? target.screenshot({ path: path.join(shotsDir, name), ...options }) : undefined;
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

/** PagerDuty's bundled reminder, which can arrive after its incidents were resolved; Gmail's preview may name only some. */
function pagerDutyReminder(id, numbers, issued, inPreview = numbers.length) {
  const plural = numbers.length === 1 ? '' : 's';
  return `<entry><title>[PagerDuty ALERT] You have ${numbers.length} TRIGGERED Incident${plural} (a42c8)</title>
<summary>${numbers.slice(0, inPreview).map((number) => `Incident #${number} Checkout errors`).join(' ')}</summary>
<link rel="alternate" href="https://mail.google.com/mail?account_id=x&amp;message_id=${id}hex&amp;view=conv" type="text/html"/>
<issued>${issued}</issued><id>${id}</id><author><name>PagerDuty</name><email>no-reply@pagerduty.com</email></author></entry>`;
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
// Gmail's action endpoint: GET serves the page holding ID_KEY, POST takes archive / mark-read requests.
const gmailActions = [];
await context.route(/^https:\/\/mail\.google\.com\/mail\/u\/\d+\/s\//, (route) => {
  const request = route.request();
  if (request.method() !== 'POST') return route.fulfill({ contentType: 'text/html', body: `<script>var ID_KEY = "ik-test";</script>` });
  const url = new URL(request.url());
  const sjr = JSON.parse(new URLSearchParams(request.postData() ?? '').get('s_jr')
    ?? request.postData().match(/name="s_jr"\r\n\r\n([\s\S]*?)\r\n--/)[1]);
  gmailActions.push({ account: Number(url.pathname.split('/')[3]), ik: url.searchParams.get('ik'), at: url.searchParams.get('at'),
    operations: sjr[1].filter((op) => Array.isArray(op[3])).map((op) => ({ code: op[3][1], thread: op[3][2] })) });
  return route.fulfill({ body: `)]}'\n40&[null,[[null,null,null,[null,1]]]]` });
});
await context.addCookies([0, 1].map((index) => ({
  name: 'GMAIL_AT', value: `at-${index}`, domain: 'mail.google.com', path: `/mail/u/${index}/`, secure: true,
})));
// Gmail's print view of one email: each PagerDuty reminder is read whole before it can be quieted.
const reminderBodies = { r1hex: [2160], r2hex: [2170, 2171] };
const printViewReads = [];
await context.route(/^https:\/\/mail\.google\.com\/mail\/u\/\d+\/\?ui=2&view=pt/, (route) => {
  const thread = new URL(route.request().url()).searchParams.get('msg');
  printViewReads.push(thread);
  const body = (reminderBodies[thread] ?? []).map((number) => `<p>Incident <a href="#">#${number}</a> Checkout errors</p>`).join('');
  return route.fulfill({ contentType: 'text/html', body: `<table class=message><tr><td>${body}</td></tr></table>` });
});
await context.route(/^https:\/\/mail\.google\.com\/mail\/u\/\d+\/$/, (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Gmail</h1>' }));
const resolved = [];
const statusByNumber = { 2160: 'resolved', 2170: 'resolved', 2171: 'resolved' };
await context.route('https://api.pagerduty.com/incidents**', (route) => {
  const request = route.request();
  const lookup = /\/incidents\/(\d+)$/.exec(new URL(request.url()).pathname);
  if (lookup && request.method() === 'GET') {
    const status = statusByNumber[lookup[1]];
    const found = { id: `Q${lookup[1]}`, incident_number: Number(lookup[1]), status, title: 'Checkout errors', html_url: `https://acme.pagerduty.com/incidents/Q${lookup[1]}` };
    return status ? route.fulfill({ json: { incident: found } }) : route.fulfill({ status: 404, json: {} });
  }
  if (request.method() === 'PUT') {
    resolved.push({ path: new URL(request.url()).pathname, from: request.headers()['from'], status: request.postDataJSON().incident.status });
    return route.fulfill({ json: { incident: { id: 'P2', status: 'resolved' } } });
  }
  pagerDutyAuth = request.headers()['authorization'];
  const statuses = new URL(request.url()).searchParams.getAll('statuses[]');
  const matching = incidents.filter((each) => statuses.includes(each.status));
  return route.fulfill({ json: { incidents: matching, total: matching.length } });
});
await context.route('https://api.pagerduty.com/users/me', (route) =>
  route.fulfill({ json: { user: { id: 'PU1', email: 'oncall@example.com', name: 'On Call' } } }));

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
await options.getByText('Bunny Notifier', { exact: true }).waitFor();
await sw(async () => {
  const { settings } = await chrome.storage.local.get('settings');
  settings.sources[0].name = 'Alice (personal)';
  await chrome.storage.local.set({ settings });
});
await options.locator('input[value="Alice (personal)"]').waitFor({ timeout: 5000 });
check('untouched settings page picks up outside changes',
  !(await options.getByText('Unsaved changes').isVisible()));
await options.getByRole('button', { name: 'Add PagerDuty' }).click();
await options.getByPlaceholder('u+xxxxxxxxxxxxxxxx').fill('pd-test-token');
await options.getByText('Unsaved changes').waitFor();
await options.getByRole('button', { name: 'Save' }).click();
await options.getByText('Unsaved changes').waitFor({ state: 'hidden' });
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
await options.setViewportSize({ width: 1120, height: 600 });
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
const ringWatcher = await context.newPage();
await ringWatcher.goto(`chrome-extension://${extensionId}/offscreen.html`);
const isRinging = async () => (await ringWatcher.title()).includes('ringing');
mail[0] = [pagerDutyReminder('r1', [2160], '2026-12-09T11:12:00Z'), pagerDutyReminder('r2', [2170, 2171], '2026-12-09T11:11:00Z', 1), entry('m2', 'Invoice #4411 is ready', 'Billing Team', '2026-12-09T11:00:00Z'), ...mail[0]];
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
const markedRead = gmailActions.flatMap((request) => request.operations.filter((op) => op.code === 3).map((op) => op.thread));
check("PagerDuty's reminders for resolved incidents stay quiet and are marked read",
  !Object.keys(notifications).some((id) => id.endsWith(':r1') || id.endsWith(':r2'))
  && markedRead.includes('r1hex') && markedRead.includes('r2hex'), JSON.stringify(markedRead));
check('each reminder is read whole, once', JSON.stringify([...printViewReads].sort()) === '["r1hex","r2hex"]',
  JSON.stringify(printViewReads));
gmailActions.length = 0;
await waitFor('ringing', isRinging).catch(() => {});
check('a triggered incident rings until handled', await isRinging());

// 4. Popup lists items per source; clicking one opens the thread.
const popup = await context.newPage();
await popup.setViewportSize({ width: 460, height: 600 });
await popup.goto(`chrome-extension://${extensionId}/popup.html`);
const toggles = popup.locator('button[aria-expanded]');
await toggles.first().waitFor();
check('PagerDuty is listed first and open, email starts collapsed', (await toggles.count()) === 3
  && (await toggles.first().innerText()).includes('PagerDuty')
  && (await toggles.first().getAttribute('aria-expanded')) === 'true'
  && (await popup.locator('button[aria-expanded="false"]').count()) === 2
  && !(await popup.getByText('Invoice #4411 is ready', { exact: true }).count()));
check('triggered incidents come before acknowledged ones',
  (await popup.locator('main').innerText()).indexOf('Checkout error rate') < (await popup.locator('main').innerText()).indexOf('Disk 80%'));
for (let index = 1; index < 3; index++) await toggles.nth(index).click();
await popup.locator('button[aria-expanded="true"]').nth(2).waitFor();
await popup.getByText('Checkout error rate above 5%').waitFor();
const text = await popup.locator('main').innerText();
const expected = ['alice@example.com', 'bob@example.com', 'PagerDuty', 'Checkout error rate above 5%', 'Deploy finished'];
check('popup shows both Gmail accounts and PagerDuty', expected.every((t) => text.includes(t)),
  expected.filter((t) => !text.includes(t)).map((t) => `missing ${t}`).join(', '));
check('popup decodes entities in snippets', text.includes("'quoted' …"));
check("the resolved incident's reminder is not listed", !text.includes('[PagerDuty ALERT]'));
await popup.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
// Show the list from the top, with Done on the triggered incident; hovering a lower row would scroll it.
await popup.locator('main').evaluate((main) => { main.scrollTop = 0; });
await popup.getByText('Checkout error rate above 5%', { exact: true }).hover();
await popup.waitForTimeout(300); // let hover colour transitions settle
await screenshot(popup.locator('#app > div'), 'popup.png');

check('the popup says it is ringing', await popup.getByText('Ringing for 1 triggered incident').isVisible());
await popup.getByRole('button', { name: 'Silence' }).click();
await popup.getByText('Ringing for 1 triggered incident').waitFor({ state: 'detached' });
await waitFor('ringing to stop', async () => !(await isRinging())).catch(() => {});
check('Silence stops the ring', !(await isRinging()));
await ringWatcher.close();

// Archive an email: Gmail gets archive + mark-read, the row and the badge drop at once.
await popup.getByText('Invoice #4411 is ready', { exact: true }).hover();
await popup.getByRole('button', { name: 'Archive' }).first().click();
await popup.getByText('Invoice #4411 is ready', { exact: true }).waitFor({ state: 'detached' });
const archived = gmailActions.flatMap((request) => request.operations.map((op) => ({ ...op, account: request.account, at: request.at })));
check('archive asks Gmail to archive and mark the thread read',
  JSON.stringify(archived) === JSON.stringify([{ code: 1, thread: 'm2hex', account: 0, at: 'at-0' }, { code: 3, thread: 'm2hex', account: 0, at: 'at-0' }])
  && gmailActions.every((request) => request.ik === 'ik-test'), JSON.stringify(archived));
check('archiving lowers the badge', (await sw(() => chrome.action.getBadgeText({}))) === '4');

// Gmail's feed still lists the archived thread for a while; it stays hidden.
await popup.getByRole('button', { name: 'Check now' }).click();
await popup.waitForTimeout(800);
check('archived email stays hidden while the feed catches up',
  !(await popup.getByText('Invoice #4411 is ready', { exact: true }).count()) && (await sw(() => chrome.action.getBadgeText({}))) === '4');

// Mark all as read asks first, then marks every listed email of that account.
gmailActions.length = 0;
const bobHeader = popup.locator('header', { hasText: 'bob@example.com' });
await bobHeader.getByRole('button', { name: 'Mark all as read' }).click();
await bobHeader.getByRole('button', { name: 'Mark 1 as read' }).click();
await popup.getByText('Deploy finished', { exact: true }).waitFor({ state: 'detached' });
check('mark all as read marks the account read',
  JSON.stringify(gmailActions.map((request) => [request.account, request.operations])) === JSON.stringify([[1, [{ code: 3, thread: 'm3hex' }]]]),
  JSON.stringify(gmailActions.map((request) => [request.account, request.operations])));
check('mark all as read lowers the badge', (await sw(() => chrome.action.getBadgeText({}))) === '3');

// Done on an incident resolves it in PagerDuty, as the token's owner, and drops it from the list.
await popup.getByText('Checkout error rate above 5%', { exact: true }).hover();
await popup.getByRole('button', { name: 'Done' }).first().click();
await popup.getByText('Checkout error rate above 5%', { exact: true }).waitFor({ state: 'detached' });
check('Done resolves the incident in PagerDuty',
  JSON.stringify(resolved) === JSON.stringify([{ path: '/incidents/P2', from: 'oncall@example.com', status: 'resolved' }]),
  JSON.stringify(resolved));
check('Done lowers the badge and clears the red', (await sw(() => chrome.action.getBadgeText({}))) === '2'
  && (await sw(() => chrome.action.getBadgeBackgroundColor({}))).join(',') !== '220,38,38,255');

await popup.bringToFront();
// Here the popup is itself a tab, so it is the current tab; window.close() then removes it.
const current = await popup.evaluate(async () => {
  const tab = await chrome.tabs.getCurrent();
  const siblings = await chrome.tabs.query({ windowId: tab.windowId });
  return { id: tab.id, index: tab.index, windowId: tab.windowId, tabIds: siblings.map((sibling) => sibling.id) };
});
const [opened] = await Promise.all([
  context.waitForEvent('page'),
  popup.getByText('Lunch on Friday?', { exact: true }).click(),
]);
await popup.waitForEvent('close', { timeout: 2000 }).catch(() => {});
await opened.waitForLoadState().catch(() => {});
// Closing the popup tab clears openerTabId, and Chrome hides the sign-in page's URL, so the new tab is the one not there before.
const windowTabs = await sw((windowId) => chrome.tabs.query({ windowId }).then((tabs) => tabs.map(({ id, index }) => ({ id, index }))),
  current.windowId);
const placed = windowTabs.find((tab) => !current.tabIds.includes(tab.id));
const expectedIndex = popup.isClosed() ? current.index : current.index + 1;
check('the thread opens right after the current tab', placed?.index === expectedIndex,
  `current tab ${current.index}, new tab ${placed?.index ?? 'not in the same window'}`);
// Extension-created tabs skip Playwright routing, so real Gmail redirects to sign-in; the redirect keeps the target.
const landed = new URL(opened.url());
const target = landed.host === 'mail.google.com' ? `${landed.origin}${landed.pathname}` : landed.searchParams.get('continue');
check('clicking an email opens its thread', target === 'https://mail.google.com/mail/u/0/' && landed.hash === '#inbox/m1hex', `${target}${landed.hash}`);

// 5. A signed-out account shows an error without breaking the others.
await context.unroute('https://mail.google.com/mail/u/*/feed/atom**');
await context.route('https://mail.google.com/mail/u/*/feed/atom**', (route) => {
  const index = Number(route.request().url().match(/\/u\/(\d+)\//)[1]);
  return index === 1 ? route.fulfill({ status: 401, headers: { 'WWW-Authenticate': 'BASIC realm="mail.google.com"' }, body: 'Unauthorized' }) : route.fulfill({ contentType: 'application/atom+xml', body: feed(index) });
});
const errorPopup = await context.newPage();
await errorPopup.setViewportSize({ width: 460, height: 600 });
await errorPopup.goto(`chrome-extension://${extensionId}/popup.html`);
await errorPopup.getByText('Not signed in to this Gmail account').waitFor();
await errorPopup.getByText('Lunch on Friday?', { exact: true }).waitFor({ timeout: 5000 });
check('opened accounts stay open next time', true);
check('signed-out account shows a sign-in notice', true);
const badge4 = await sw(() => chrome.action.getBadgeText({}));
check('badge drops only the failing account', badge4 === '2', `badge "${badge4}"`);
await screenshot(errorPopup.locator('#app > div'), 'popup-signed-out.png');

await context.close();
rmSync(userDataDir, { recursive: true, force: true });
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
