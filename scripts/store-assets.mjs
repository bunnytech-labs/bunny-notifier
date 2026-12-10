// Renders the Chrome Web Store images (store/, exact store sizes) and sharper 2x copies for the README
// and the GitHub social preview (docs/images/), from the screenshots in docs/images, in a Linear-style frame.
// Run through `pnpm assets`, which takes fresh screenshots first.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArrowLeft, ArrowRight, LockKeyhole, Puzzle, RotateCw, User } from 'lucide-react';

const root = path.resolve(import.meta.dirname, '..');
mkdirSync(path.join(root, 'store'), { recursive: true });

const base64 = (file) => readFileSync(path.join(root, file)).toString('base64');
const png = (file) => `data:image/png;base64,${base64(file)}`;
const icon = `data:image/svg+xml;base64,${base64('public/icons/icon.svg')}`;
const font = `data:font/woff2;base64,${base64('node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2')}`;
const lucide = (Icon, size = 16) => renderToStaticMarkup(createElement(Icon, { size, strokeWidth: 1.75 }));

const css = `
  @font-face { font-family: Inter; src: url(${font}) format('woff2'); font-weight: 100 900; }
  * { box-sizing: border-box; margin: 0; }
  body { position: relative; height: 100vh; overflow: hidden; font-family: Inter, system-ui, sans-serif; color: #f7f8f8;
    font-feature-settings: "cv11", "ss01"; font-optical-sizing: auto; -webkit-font-smoothing: antialiased;
    background: radial-gradient(ellipse 70% 45% at 50% 100%, rgb(255 255 255 / .07), transparent 70%),
                radial-gradient(ellipse 45% 35% at 50% 78%, rgb(94 106 210 / .10), transparent 70%),
                linear-gradient(#08090a, #0c0d0e); }

  .hero { position: absolute; left: 132px; right: 132px; top: 82px; }
  .hero h1 { font-size: 58px; font-weight: 520; line-height: 1.04; letter-spacing: -0.028em; }
  .hero .row { margin-top: 26px; display: flex; align-items: baseline; justify-content: space-between; }
  .hero p { font-size: 17px; color: #8a8f98; letter-spacing: -0.005em; }
  .hero .aside { font-size: 15px; color: #8a8f98; display: flex; gap: 10px; }
  .hero .aside b { font-weight: 560; color: #f7f8f8; }

  .frame { position: absolute; left: 132px; right: 132px; top: 316px; height: 560px; padding: 7px; border-radius: 16px;
    background: rgb(255 255 255 / .025); border: 1px solid rgb(255 255 255 / .08);
    box-shadow: 0 40px 120px rgb(0 0 0 / .55), inset 0 1px 0 rgb(255 255 255 / .05); }
  .screen { position: relative; height: 100%; overflow: hidden; border-radius: 10px; background: #0f1011;
    border: 1px solid rgb(255 255 255 / .06); }
  .fade { position: absolute; left: 0; right: 0; bottom: 0; height: 110px; background: linear-gradient(rgb(8 9 10 / 0), #0b0c0d); }

  .toolbar { height: 50px; display: flex; align-items: center; gap: 8px; padding: 0 12px; color: #6b6f76;
    border-bottom: 1px solid rgb(255 255 255 / .06); background: #121314; }
  .lights { display: flex; gap: 8px; margin-right: 10px; }
  .lights i { width: 12px; height: 12px; border-radius: 50%; display: block; background: #2a2b2e; }
  .btn { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 8px; position: relative; }
  .btn.pressed { background: rgb(255 255 255 / .08); }
  .omnibox { flex: 1; height: 32px; margin: 0 8px; border-radius: 9px; background: #1a1b1d; display: flex; align-items: center; gap: 9px;
    padding: 0 12px; font-size: 13px; color: #c2c4cb; }
  .omnibox .muted { color: #6b6f76; }
  .ext { width: 19px; height: 19px; }
  .badge { position: absolute; right: -2px; bottom: 1px; min-width: 16px; height: 13px; padding: 0 3px; border-radius: 7px;
    background: #dc2626; color: #fff; font-size: 9.5px; font-weight: 700; line-height: 13px; text-align: center; }
  /* A muted profile button, so the extension's icon and badge are the only colour in the toolbar. */
  .avatar { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: #232427; color: #6b6f76; }

  .popup { position: absolute; border-radius: 12px; overflow: hidden;
    box-shadow: 0 28px 70px rgb(0 0 0 / .6), 0 0 0 1px rgb(255 255 255 / .12); }
  .note { position: absolute; width: 372px; padding: 13px 14px; border-radius: 18px; display: flex; gap: 12px;
    background: rgb(40 41 44 / .82); backdrop-filter: blur(24px); border: 1px solid rgb(255 255 255 / .09);
    box-shadow: 0 22px 60px rgb(0 0 0 / .5); }
  .note img { width: 36px; height: 36px; }
  .note .app { font-size: 11px; letter-spacing: .04em; color: #8a8f98; display: flex; justify-content: space-between; }
  .note b { display: block; margin-top: 3px; font-size: 14px; font-weight: 600; }
  .note span { display: block; margin-top: 1px; font-size: 13px; color: #c2c4cb; }
  .note small { display: block; margin-top: 2px; font-size: 12px; color: #8a8f98; }
  .note .action { display: inline-block; margin-top: 10px; padding: 5px 12px; border-radius: 8px; font-size: 12.5px; font-weight: 550;
    color: #f7f8f8; background: rgb(255 255 255 / .1); }
`;

/** A dim, generic dark web app, so the extension is the only thing in focus. */
const fakePage = `
  <div style="position:absolute;top:50px;bottom:0;left:0;width:220px;border-right:1px solid rgb(255 255 255 / .05);padding:22px 18px">
    <div style="width:96px;height:12px;border-radius:6px;background:#1f2023"></div>
    ${[118, 92, 132, 84, 110, 76].map((width) => `<div style="margin-top:20px;width:${width}px;height:8px;border-radius:4px;background:#191a1c"></div>`).join('')}
  </div>
  <div style="position:absolute;top:50px;left:220px;right:0;bottom:0;padding:30px 34px">
    <div style="width:240px;height:16px;border-radius:7px;background:#1f2023"></div>
    <div style="margin-top:10px;width:380px;height:9px;border-radius:5px;background:#18191b"></div>
    <div style="margin-top:28px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px">
      ${[0, 1, 2].map(() => `<div style="height:96px;border-radius:10px;background:#131415;border:1px solid rgb(255 255 255 / .05)"></div>`).join('')}
    </div>
    <div style="margin-top:14px;height:300px;border-radius:10px;background:#131415;border:1px solid rgb(255 255 255 / .05)"></div>
  </div>`;

function browser({ url, page, badge = '5', pressed = false, overlay = '' }) {
  return `
  <div class="frame"><div class="screen">
    <div class="toolbar">
      <div class="lights"><i></i><i></i><i></i></div>
      <div class="btn">${lucide(ArrowLeft)}</div><div class="btn">${lucide(ArrowRight)}</div><div class="btn">${lucide(RotateCw)}</div>
      <div class="omnibox">${lucide(LockKeyhole, 13)}${url}</div>
      <div class="btn${pressed ? ' pressed' : ''}"><img class="ext" src="${icon}"><span class="badge">${badge}</span></div>
      <div class="btn">${lucide(Puzzle)}</div>
      <div class="btn"><div class="avatar">${lucide(User, 13)}</div></div>
    </div>
    ${page}
    ${overlay}
  </div></div>
  <div class="fade"></div>`;
}

const hero = ({ title, subtitle, tag, note }) => `
  <div class="hero">
    <h1>${title}</h1>
    <div class="row"><p>${subtitle}</p><div class="aside"><b>${tag}</b><span>${note}</span></div></div>
  </div>`;

const dashboardUrl = `<span>app.acme.dev</span><span class="muted">/dashboard</span>`;
/** The popup hangs from the bell: its right edge lines up with the bell's button. */
const popupUnderBell = (width) =>
  `<img class="popup" src="${png('docs/images/popup.png')}" style="top:56px;right:${12 + 30 + 8 + 30 + 8 - 30 + 30}px;width:${width}px">`;

const popupShot = `<style>${css}</style>
  ${hero({
    title: 'Your inbox and on-call,<br>one glance away',
    subtitle: 'Unread Gmail and PagerDuty incidents, counted on your Chrome toolbar.',
    tag: 'New',
    note: 'Rings until handled →',
  })}
  ${browser({ url: dashboardUrl, page: fakePage, pressed: true, overlay: popupUnderBell(440) })}`;

const notificationsShot = `<style>${css}</style>
  ${hero({
    title: 'Never miss<br>a triggered incident',
    subtitle: 'A desktop alert and a sound per account. Incidents ring until someone is on it.',
    tag: 'New',
    note: 'Done from the list →',
  })}
  ${browser({
    url: dashboardUrl,
    page: fakePage,
    overlay: `
      <div class="note" style="top:68px;right:16px"><img src="${icon}"><div style="flex:1">
        <div class="app"><span>BUNNY NOTIFIER</span><span>now</span></div>
        <b>Checkout API</b><span>Checkout error rate above 5%</span><small>PagerDuty · #102 · high urgency</small>
        <div class="action">Silence</div></div></div>
      <div class="note" style="top:212px;right:16px"><img src="${icon}"><div style="flex:1">
        <div class="app"><span>BUNNY NOTIFIER</span><span>1m</span></div>
        <b>Billing Team</b><span>Invoice #4411 is ready</span><small>alice@example.com</small></div></div>`,
  })}`;

const settingsShot = `<style>${css}</style>
  ${hero({
    title: 'Set up once,<br>then forget it',
    subtitle: 'Gmail accounts are found for you. PagerDuty takes one token.',
    tag: 'Private',
    note: 'No servers, no tracking',
  })}
  ${browser({
    url: `<span>Bunny Notifier</span><span class="muted">chrome-extension://…/options.html</span>`,
    page: `<img src="${png('docs/images/settings.png')}" style="width:100%;display:block">`,
  })}`;

const promoTile = `<style>${css}
    body { display: flex; flex-direction: column; justify-content: center; padding: 0 36px; }
    .name { display: flex; align-items: center; gap: 14px; font-size: 28px; font-weight: 560; letter-spacing: -0.022em; }
    .name img { width: 60px; height: 60px; }
    .tile p { margin-top: 16px; font-size: 16px; line-height: 1.45; color: #8a8f98; }
  </style>
  <div class="tile"><div class="name"><img src="${icon}">Bunny Notifier</div>
  <p>Gmail and PagerDuty, counted on your toolbar.<br>Incidents ring until handled.</p></div>`;

const socialPreview = `<style>${css}
    .brand { position: absolute; left: 96px; top: 72px; display: flex; align-items: center; gap: 12px; font-size: 20px; font-weight: 560; }
    .brand img { width: 40px; height: 40px; }
    .copy { position: absolute; left: 96px; top: 176px; width: 560px; }
    .copy h1 { font-size: 60px; font-weight: 520; line-height: 1.04; letter-spacing: -0.03em; white-space: nowrap; }
    .copy p { margin-top: 22px; font-size: 20px; line-height: 1.45; color: #8a8f98; }
  </style>
  <div class="brand"><img src="${icon}">Bunny Notifier</div>
  <div class="copy"><h1>Your inbox<br>and on-call,<br>one glance away</h1>
  <p>Unread Gmail and PagerDuty incidents, counted on your Chrome toolbar.</p></div>
  <img class="popup" src="${png('docs/images/popup.png')}" style="top:64px;right:96px;width:420px">
  <div class="fade"></div>`;

const githubThemes = {
  light: { surface: '#ffffff', edge: '#d1d9e0', ink: '#1f2328', muted: '#59636e', shadow: 'rgb(31 35 40 / .06)' },
  dark: { surface: '#212830', edge: '#3d444d', ink: '#f0f6fc', muted: '#9198a1', shadow: 'rgb(1 4 9 / .5)' },
};

/** The README's install button, one per GitHub theme: the icon wears the toolbar's blue count badge. */
const installButton = (theme) => {
  const t = githubThemes[theme];
  return `<style>${css}
  body { height: 100vh; display: grid; place-items: center; background: transparent; }
  .install { display: flex; align-items: center; gap: 13px; height: 60px; padding: 0 22px 0 12px; white-space: nowrap;
    border-radius: 14px; background: ${t.surface}; border: 1px solid ${t.edge}; box-shadow: 0 1px 2px ${t.shadow}; }
  .mark { position: relative; width: 38px; height: 38px; }
  .mark img { width: 100%; height: 100%; }
  .count { position: absolute; right: -6px; bottom: -5px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px;
    display: grid; place-items: center; font-size: 11px; font-weight: 650; color: #fff; background: #2563eb;
    box-shadow: 0 0 0 2px ${t.surface}; }
  .install b { display: block; font-size: 18px; font-weight: 620; letter-spacing: -0.014em; line-height: 1.2; color: ${t.ink}; }
  .install small { display: block; font-size: 12.5px; font-weight: 450; line-height: 1.3; color: ${t.muted}; }
</style>
<div class="install"><span class="mark"><img src="${icon}" alt=""><span class="count">3</span></span>
<span><b>Add to Chrome</b><small>Free on the Chrome Web Store</small></span></div>`;
};

const store = { width: 1280, height: 800 };
const button = { width: 276, height: 68 };
const images = [
  { file: 'store/screenshot-1-popup.png', size: store, html: popupShot },
  { file: 'store/screenshot-2-notifications.png', size: store, html: notificationsShot },
  { file: 'store/screenshot-3-settings.png', size: store, html: settingsShot },
  { file: 'store/promo-small-440x280.png', size: { width: 440, height: 280 }, html: promoTile },
  { file: 'docs/images/screenshot-1-popup.png', size: store, html: popupShot, scale: 2 },
  { file: 'docs/images/screenshot-2-notifications.png', size: store, html: notificationsShot, scale: 2 },
  { file: 'docs/images/screenshot-3-settings.png', size: store, html: settingsShot, scale: 2 },
  { file: 'docs/images/social-preview.png', size: { width: 1280, height: 640 }, html: socialPreview },
  { file: 'docs/images/add-to-chrome-light.png', size: button, html: installButton('light'), scale: 3, transparent: true },
  { file: 'docs/images/add-to-chrome-dark.png', size: button, html: installButton('dark'), scale: 3, transparent: true },
];

const chrome = await chromium.launch();
for (const { file, size, html, scale = 1, transparent = false } of images) {
  const page = await chrome.newPage({ viewport: size, deviceScaleFactor: scale });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(root, file), omitBackground: transparent });
  await page.close();
  console.log(file);
}
await chrome.close();
