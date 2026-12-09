// Renders the Chrome Web Store images (store/) and the GitHub social preview (docs/images/)
// from the screenshots in docs/images, framed in a mock Chrome window.
// Run through `pnpm assets`, which takes fresh screenshots first.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArrowLeft, ArrowRight, EllipsisVertical, LockKeyhole, Puzzle, RotateCw, Star, X } from 'lucide-react';

const root = path.resolve(import.meta.dirname, '..');
mkdirSync(path.join(root, 'store'), { recursive: true });

const base64 = (file) => readFileSync(path.join(root, file)).toString('base64');
const png = (file) => `data:image/png;base64,${base64(file)}`;
const icon = `data:image/svg+xml;base64,${base64('public/icons/icon.svg')}`;
const font = `data:font/woff2;base64,${base64('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')}`;
const lucide = (Icon, size = 16) => renderToStaticMarkup(createElement(Icon, { size, strokeWidth: 1.75 }));

const css = `
  @font-face { font-family: Inter; src: url(${font}) format('woff2'); font-weight: 100 900; }
  * { box-sizing: border-box; margin: 0; }
  body { font-family: Inter, system-ui, sans-serif; color: #eeeff1; -webkit-font-smoothing: antialiased; overflow: hidden;
    background: radial-gradient(ellipse 70% 60% at 50% 0%, rgb(94 106 210 / .35), transparent 70%),
                radial-gradient(ellipse 50% 50% at 100% 100%, rgb(56 189 248 / .15), transparent 70%), #08090b; }
  .caption { text-align: center; padding-top: 44px; }
  .caption h1 { font-size: 40px; font-weight: 650; letter-spacing: -0.025em; }
  .caption p { margin-top: 10px; font-size: 19px; color: #9a9ca5; }

  .window { position: absolute; left: 80px; top: 168px; width: 1120px; height: 600px; border-radius: 12px; overflow: hidden;
    background: #35363a; box-shadow: 0 40px 100px rgb(0 0 0 / .6), 0 0 0 1px rgb(255 255 255 / .1); }
  .tabs { height: 40px; background: #202124; display: flex; align-items: flex-end; padding-left: 84px; position: relative; }
  .lights { position: absolute; left: 16px; top: 14px; display: flex; gap: 8px; }
  .lights i { width: 12px; height: 12px; border-radius: 50%; display: block; }
  .tab { height: 32px; width: 236px; padding: 0 12px; display: flex; align-items: center; gap: 8px; font-size: 12px; color: #9aa0a6; }
  .tab.active { background: #35363a; color: #e8eaed; border-radius: 10px 10px 0 0; }
  .tab .title { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .favicon { width: 16px; height: 16px; border-radius: 4px; flex-shrink: 0; }
  .toolbar { height: 44px; display: flex; align-items: center; gap: 6px; padding: 0 10px; color: #9aa0a6; border-bottom: 1px solid #202124; }
  .toolbar .btn { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; position: relative; }
  .omnibox { flex: 1; height: 32px; border-radius: 16px; background: #202124; display: flex; align-items: center; gap: 10px;
    padding: 0 14px; font-size: 13px; color: #e8eaed; margin: 0 6px; }
  .omnibox .muted { color: #9aa0a6; }
  .ext { width: 18px; height: 18px; }
  .badge { position: absolute; right: -1px; bottom: 0; min-width: 15px; height: 12px; padding: 0 3px; border-radius: 6px;
    background: #dc2626; color: #fff; font-size: 9px; font-weight: 700; line-height: 12px; text-align: center; }
  .pressed { background: rgb(255 255 255 / .12); }
  .avatar { width: 24px; height: 24px; border-radius: 50%; background: linear-gradient(135deg, #f59e0b, #ec4899); }
  .page { position: absolute; top: 84px; left: 0; right: 0; bottom: 0; background: #f4f5f7; overflow: hidden; }

  .popup { position: absolute; border-radius: 10px; overflow: hidden;
    box-shadow: 0 24px 60px rgb(0 0 0 / .55), 0 0 0 1px rgb(255 255 255 / .12); }
  .note { position: absolute; width: 380px; padding: 14px 16px; border-radius: 18px; display: flex; gap: 12px;
    background: rgb(44 44 48 / .92); backdrop-filter: blur(20px); box-shadow: 0 18px 50px rgb(0 0 0 / .5), 0 0 0 1px rgb(255 255 255 / .1); }
  .note img { width: 38px; height: 38px; }
  .note .app { font-size: 11px; color: #a1a1aa; display: flex; justify-content: space-between; }
  .note b { display: block; margin-top: 2px; font-size: 14px; font-weight: 600; }
  .note span { display: block; font-size: 13px; color: #d4d4d8; margin-top: 1px; }
`;

/** A generic web app, so the extension is the only thing in focus. */
const fakePage = `
  <div style="position:absolute;inset:0 auto 0 0;width:210px;background:#fff;border-right:1px solid #e5e7eb;padding:22px 18px">
    <div style="width:110px;height:14px;border-radius:7px;background:#d1d5db"></div>
    ${[90, 120, 70, 105, 80].map((width) => `<div style="margin-top:22px;width:${width}px;height:9px;border-radius:5px;background:#e5e7eb"></div>`).join('')}
  </div>
  <div style="position:absolute;left:250px;right:40px;top:30px">
    <div style="width:260px;height:20px;border-radius:8px;background:#d1d5db"></div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:26px">
      ${[0, 1, 2].map(() => `<div style="height:110px;border-radius:12px;background:#fff;border:1px solid #e5e7eb"></div>`).join('')}
    </div>
    <div style="margin-top:18px;height:260px;border-radius:12px;background:#fff;border:1px solid #e5e7eb"></div>
  </div>`;

function chromeWindow({ tabTitle, favicon, url, page, badge = '5', pressed = false }) {
  return `
  <div class="window">
    <div class="tabs">
      <div class="lights"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></div>
      <div class="tab active">${favicon}<span class="title">${tabTitle}</span>${lucide(X, 13)}</div>
      <div class="tab"><div class="favicon" style="background:#5f6368"></div><span class="title">Docs</span></div>
    </div>
    <div class="toolbar">
      <div class="btn">${lucide(ArrowLeft)}</div><div class="btn">${lucide(ArrowRight)}</div><div class="btn">${lucide(RotateCw)}</div>
      <div class="omnibox">${lucide(LockKeyhole, 14)}${url}<span style="margin-left:auto" class="muted">${lucide(Star, 15)}</span></div>
      <div class="btn${pressed ? ' pressed' : ''}"><img class="ext" src="${icon}"><span class="badge">${badge}</span></div>
      <div class="btn">${lucide(Puzzle)}</div>
      <div class="btn"><div class="avatar"></div></div>
      <div class="btn">${lucide(EllipsisVertical)}</div>
    </div>
    <div class="page">${page}</div>
  </div>`;
}

const caption = (title, subtitle) => `<div class="caption"><h1>${title}</h1><p>${subtitle}</p></div>`;
const genericFavicon = `<div class="favicon" style="background:linear-gradient(135deg,#6366f1,#22d3ee)"></div>`;
const extensionIconX = 80 + 1120 - 10 - 28 * 4 - 6 * 3; // the bell's toolbar button, counted from the window's right edge

const popupShot = `<style>${css}</style>
  ${caption('🔔 Mail and incidents, one click away', 'Every Gmail account and PagerDuty, counted on your toolbar.')}
  ${chromeWindow({ tabTitle: 'Acme · Dashboard', favicon: genericFavicon, url: 'app.acme.dev/dashboard', page: fakePage, pressed: true })}
  <img class="popup" src="${png('docs/images/popup.png')}" style="top:${168 + 84 + 2}px;left:${extensionIconX + 28 - 356}px;width:356px">`;

const settingsShot = `<style>${css}</style>
  ${caption('⚙️ Your accounts, your alerts', 'Pick the folder, the sound and the button for each account.')}
  ${chromeWindow({
    tabTitle: 'Bunny Notifier settings',
    favicon: `<img class="favicon" src="${icon}">`,
    url: '<span>Bunny Notifier</span><span class="muted">chrome-extension://…/options.html</span>',
    page: `<img src="${png('docs/images/settings.png')}" style="width:100%;display:block">`,
  })}`;

const notificationsShot = `<style>${css}</style>
  ${caption('🚨 Never miss a page', 'A desktop notification and a sound for each new email or incident.')}
  ${chromeWindow({ tabTitle: 'Acme · Dashboard', favicon: genericFavicon, url: 'app.acme.dev/dashboard', page: fakePage })}
  <div class="note" style="top:236px;right:44px"><img src="${icon}"><div style="flex:1">
    <div class="app"><span>BUNNY NOTIFIER · PagerDuty</span><span>now</span></div>
    <b>Checkout error rate above 5%</b><span>Checkout API · #102 · high urgency</span></div></div>
  <div class="note" style="top:338px;right:44px"><img src="${icon}"><div style="flex:1">
    <div class="app"><span>BUNNY NOTIFIER · alice@example.com</span><span>1m</span></div>
    <b>Billing Team</b><span>Invoice #4411 is ready</span></div></div>`;

const promoTile = `<style>${css}
    body { display: flex; flex-direction: column; justify-content: center; padding: 0 34px; }
    .name { display: flex; align-items: center; gap: 16px; font-size: 30px; font-weight: 650; letter-spacing: -0.02em; }
    .name img { width: 72px; height: 72px; }
    p { margin-top: 18px; font-size: 18px; line-height: 1.45; color: #c7c9d1; }
  </style>
  <div class="name"><img src="${icon}">Bunny Notifier</div>
  <p>📬 Gmail and 🚨 PagerDuty,<br>counted on your toolbar.</p>`;

const socialPreview = `<style>${css}
    .copy { position: absolute; left: 80px; top: 150px; width: 560px; }
    .copy img { width: 112px; height: 112px; }
    .copy h1 { margin-top: 28px; font-size: 60px; font-weight: 680; letter-spacing: -0.03em; }
    .copy p { margin-top: 16px; font-size: 24px; line-height: 1.45; color: #a7a9b2; }
  </style>
  <div class="copy"><img src="${icon}"><h1>Bunny Notifier</h1><p>📬 Unread Gmail and 🚨 PagerDuty incidents, counted on your Chrome toolbar.</p></div>
  <img class="popup" src="${png('docs/images/popup.png')}" style="top:60px;right:90px;width:380px">`;

const images = [
  { file: 'store/screenshot-1-popup.png', size: { width: 1280, height: 800 }, html: popupShot },
  { file: 'store/screenshot-2-notifications.png', size: { width: 1280, height: 800 }, html: notificationsShot },
  { file: 'store/screenshot-3-settings.png', size: { width: 1280, height: 800 }, html: settingsShot },
  { file: 'store/promo-small-440x280.png', size: { width: 440, height: 280 }, html: promoTile },
  { file: 'docs/images/social-preview.png', size: { width: 1280, height: 640 }, html: socialPreview },
];

const browser = await chromium.launch();
for (const { file, size, html } of images) {
  const page = await browser.newPage({ viewport: size });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(root, file) });
  await page.close();
  console.log(file);
}
await browser.close();
