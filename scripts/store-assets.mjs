// Renders the Chrome Web Store images in store/ from the screenshots in docs/images.
// Run through `pnpm assets`, which takes fresh screenshots first.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const storeDir = path.join(root, 'store');
mkdirSync(storeDir, { recursive: true });

const dataUrl = (file) => `data:image/png;base64,${readFileSync(path.join(root, file)).toString('base64')}`;
const icon = `data:image/svg+xml;base64,${readFileSync(path.join(root, 'public/icons/icon.svg')).toString('base64')}`;

const baseCss = `
  * { box-sizing: border-box; margin: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #fff;
    background: radial-gradient(circle at 20% 20%, #1d4ed8 0%, #0b1220 60%); overflow: hidden; }
  .brand { display: flex; align-items: center; gap: 14px; font-size: 22px; font-weight: 600; opacity: .9; }
  .brand img { width: 44px; height: 44px; }
  h1 { font-size: 46px; line-height: 1.12; letter-spacing: -0.02em; margin: 28px 0 22px; }
  li { font-size: 21px; line-height: 1.45; color: rgb(255 255 255 / .78); margin: 0 0 10px 0; list-style: none; padding-left: 26px; position: relative; }
  li::before { content: ''; position: absolute; left: 0; top: 11px; width: 9px; height: 9px; border-radius: 50%; background: #60a5fa; }
  .shot { border-radius: 14px; box-shadow: 0 30px 80px rgb(0 0 0 / .55), 0 0 0 1px rgb(255 255 255 / .08); }
`;

function screenshotPage({ headline, bullets, image, imageWidth }) {
  return `<style>${baseCss}
    body { width: 1280px; height: 800px; display: flex; align-items: center; gap: 56px; padding: 0 72px; }
    .copy { flex: 1; }
  </style>
  <div class="copy">
    <div class="brand"><img src="${icon}">Bunny Notifier</div>
    <h1>${headline}</h1>
    <ul>${bullets.map((bullet) => `<li>${bullet}</li>`).join('')}</ul>
  </div>
  <img class="shot" src="${image}" style="width:${imageWidth}px">`;
}

const promoTile = `<style>${baseCss}
    body { width: 440px; height: 280px; display: flex; flex-direction: column; justify-content: center; padding: 0 36px; }
    .brand { font-size: 30px; gap: 16px; } .brand img { width: 64px; height: 64px; }
    p { margin-top: 18px; font-size: 18px; line-height: 1.4; color: rgb(255 255 255 / .8); }
  </style>
  <div class="brand"><img src="${icon}">Bunny Notifier</div>
  <p>Unread Gmail and open PagerDuty incidents, counted in your toolbar.</p>`;

const images = [
  {
    file: 'screenshot-1-popup.png',
    size: { width: 1280, height: 800 },
    html: screenshotPage({
      headline: 'Unread mail and incidents, one click away',
      bullets: [
        'A live counter on the toolbar icon',
        'Every Gmail account and PagerDuty in one list',
        'Red badge while an incident is triggered',
        'Click to open the thread or incident',
      ],
      image: dataUrl('docs/images/popup.png'),
      imageWidth: 400,
    }),
  },
  {
    file: 'screenshot-2-settings.png',
    size: { width: 1280, height: 800 },
    html: screenshotPage({
      headline: 'Your accounts, your alerts',
      bullets: [
        'Finds the Gmail accounts you are signed in to',
        'Inbox, Primary tab, Important or a label',
        'PagerDuty: yours or all, any urgency, US or EU',
        'Desktop notification and sound per account',
      ],
      image: dataUrl('docs/images/settings.png'),
      imageWidth: 680,
    }),
  },
  { file: 'promo-small-440x280.png', size: { width: 440, height: 280 }, html: promoTile },
];

const browser = await chromium.launch();
for (const { file, size, html } of images) {
  const page = await browser.newPage({ viewport: size });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: path.join(storeDir, file) });
  await page.close();
  console.log(`store/${file}`);
}
await browser.close();
